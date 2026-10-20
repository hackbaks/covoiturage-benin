/** Remplacement automatique (spécification 10) : recherche, propositions, transfert atomique, paiement, remboursement. */
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { ConflictException } from '@nestjs/common';
import { Fixture, buildServices, resetPolicyVersions } from './helpers';
import { bootApp } from './http-kit';
import { BAD_PHONE, GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

const COTONOU = { lat: 6.3703, lng: 2.3912 };
const PORTO_NOVO = { lat: 6.4969, lng: 2.6289 };
const PARAKOU = { lat: 9.3372, lng: 2.6303 };
const NATITINGOU = { lat: 10.3042, lng: 1.3796 };

/** Demain à `hourUtc` h UTC : toujours le même jour au Bénin pour deux heures proches, quelle que soit l'heure du test. */
const tomorrow = (hourUtc: number, plusDays = 1) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + plusDays, hourUtc));
};

run('Remplacement automatique (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  let http: Awaited<ReturnType<typeof bootApp>>;
  jest.setTimeout(120_000);

  beforeAll(async () => {
    await s.prisma.$connect();
    http = await bootApp(s);
  });
  afterAll(async () => {
    await http.app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  type Driver = { id: string; vehicleId: string };
  const mk = (driver: Driver, at: Date, fareXof: number, seats = 3, route: 'south' | 'north' = 'south') =>
    s.trips.create(driver.id, {
      originLabel: route === 'south' ? 'Cotonou' : 'Parakou',
      destinationLabel: route === 'south' ? 'Porto-Novo' : 'Natitingou',
      origin: route === 'south' ? COTONOU : PARAKOU,
      destination: route === 'south' ? PORTO_NOVO : NATITINGOU,
      departureAt: at, seats, fareXof, vehicleId: driver.vehicleId, preexistingDeclared: true,
    });

  /** Passager accepté et payé sur un trajet de `fare` FCFA ; le conducteur annule avec recherche de remplacement. */
  async function cancelled(opts: { fare?: number; route?: 'south' | 'north'; hourUtc?: number; day?: number } = {}) {
    const fare = opts.fare ?? 2000;
    const driver = await fx.user({ driver: true });
    const trip = await mk(driver, tomorrow(opts.hourUtc ?? 8, opts.day ?? 1), fare, 3, opts.route ?? 'south');
    const pax = await fx.user();
    const booking = await s.bookings.create(pax.id, { tripId: trip.id });
    if (fare > 0) await k.pay(pax, booking.id);
    await s.bookings.accept(driver.id, booking.id);
    const result = await s.trips.cancel(driver.id, trip.id, { search: true });
    const c = await s.prisma.replacementCase.findUniqueOrThrow({ where: { bookingId: booking.id } });
    return { driver, trip, pax, booking, result, c };
  }
  const offers = (bookingId: string) => s.prisma.replacementOffer.findMany({ where: { bookingId }, orderBy: { createdAt: 'asc' } });
  const payment = (bookingId: string) => k.payment(bookingId);
  const seatsLeft = async (tripId: string) => (await s.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;

  describe('annulation avec recherche', () => {
    it('garde les fonds en séquestre, ouvre un dossier et prévient le passager (push et centre de notifications)', async () => {
      const { pax, booking, result, c } = await cancelled();
      expect(result).toMatchObject({ cancelled: true, notified: 1, searching: 1 });
      expect(c).toMatchObject({ status: 'SEARCHING', reason: 'DRIVER_CANCELLED' });
      expect(await payment(booking.id)).toMatchObject({ status: 'HELD', refundedXof: 0 });
      expect(await s.prisma.refund.count({ where: { paymentId: (await payment(booking.id)).id } })).toBe(0);
      const rows = await s.prisma.notification.findMany({ where: { userId: pax.id, type: 'TRIP_CANCELLED' } });
      expect(rows.map((r) => r.channel).sort()).toEqual(['IN_APP', 'PUSH']);
      expect((rows[0].payload as any).searching).toBe(true);
    });

    it('sans recherche, le comportement historique est conservé : remboursement intégral immédiat', async () => {
      const driver = await fx.user({ driver: true });
      const trip = await mk(driver, tomorrow(8), 2000);
      const pax = await fx.user();
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await k.pay(pax, booking.id);
      await s.bookings.accept(driver.id, booking.id);
      expect(await s.trips.cancel(driver.id, trip.id)).toMatchObject({ searching: 0 });
      expect(await payment(booking.id)).toMatchObject({ status: 'REFUNDED' });
      expect(await s.prisma.replacementCase.count({ where: { bookingId: booking.id } })).toBe(0);
    });

    it('une demande pas encore acceptée est remboursée tout de suite et n’ouvre pas de dossier', async () => {
      const driver = await fx.user({ driver: true });
      const trip = await mk(driver, tomorrow(8), 2000);
      const pax = await fx.user();
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await k.pay(pax, booking.id); // PENDING
      expect(await s.trips.cancel(driver.id, trip.id, { search: true })).toMatchObject({ notified: 1, searching: 0 });
      expect(await payment(booking.id)).toMatchObject({ status: 'REFUNDED' });
    });
  });

  describe('recherche et propositions', () => {
    it('propose 1 à 3 trajets du même jour, au départ plus tardif, et exclut le trajet annulé et les autres jours', async () => {
      const { pax, booking, trip, driver } = await cancelled({ hourUtc: 8 });
      const d2 = await fx.user({ driver: true });
      const later = await mk(d2, tomorrow(10), 2000);
      const earlier = await mk(await fx.user({ driver: true }), tomorrow(7), 2000); // avant le départ initial
      const otherDay = await mk(await fx.user({ driver: true }), tomorrow(10, 2), 2000);
      const full = await mk(await fx.user({ driver: true }), tomorrow(11), 2000, 1);
      await s.prisma.trip.update({ where: { id: full.id }, data: { seatsAvailable: 0 } });

      expect(await s.replacement.processPending()).toBeGreaterThanOrEqual(1);
      const ids = (await offers(booking.id)).map((o) => o.tripId);
      expect(ids).toContain(later.id);
      for (const excluded of [trip.id, earlier.id, otherDay.id, full.id]) expect(ids).not.toContain(excluded);
      expect(ids.length).toBeLessThanOrEqual(3);
      expect((await s.prisma.replacementCase.findUniqueOrThrow({ where: { bookingId: booking.id } })).status).toBe('OFFERED');
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'REPLACEMENT_OFFERED', channel: 'PUSH' } })).toBe(1);
      expect(driver.id).toBeTruthy();

      const view = await s.replacement.alternatives(pax.id, booking.id);
      expect(view.offers.find((o) => o.tripId === later.id)).toMatchObject({ payment: { deltaXof: 0, topUpRequired: false } });
    });

    it('la propriété du dossier est vérifiée', async () => {
      const { booking } = await cancelled();
      const stranger = await fx.user();
      await expect(s.replacement.alternatives(stranger.id, booking.id)).rejects.toThrow('Aucune recherche');
    });

    it('aucune alternative : remboursement intégral automatique et notification dédiée', async () => {
      const { pax, booking, c } = await cancelled({ route: 'north' });
      expect(await s.replacement.processCase(c.id)).toBe('REFUNDED');
      expect(await s.replacement.processCase(c.id)).toBe('SKIPPED'); // rejeu sans effet
      expect(await payment(booking.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 2000 });
      expect(await s.prisma.replacementCase.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ status: 'REFUNDED', outcome: 'REFUND_NO_ALTERNATIVE' });
      const refunds = await s.prisma.refund.findMany({ where: { paymentId: (await payment(booking.id)).id } });
      expect(refunds).toMatchObject([{ amountXof: 2000 }]);
      const note = await s.prisma.notification.findFirstOrThrow({ where: { userId: pax.id, type: 'REPLACEMENT_NO_ALTERNATIVE', channel: 'IN_APP' } });
      expect(note.payload).toMatchObject({ bookingId: booking.id });
      expect(require('../src/notifications/templates').render('REPLACEMENT_NO_ALTERNATIVE').body).toBe('Aucun trajet alternatif trouvé, remboursement en cours.');
    });

    it('proposition expirée : remboursement intégral ; avec une autre proposition ouverte, aucun remboursement', async () => {
      const { booking, c } = await cancelled({ route: 'south', hourUtc: 6 });
      const mine = await mk(await fx.user({ driver: true }), tomorrow(9), 2000);
      await s.replacement.processCase(c.id);
      expect((await offers(booking.id)).map((o) => o.tripId)).toContain(mine.id);
      await s.prisma.replacementOffer.updateMany({ where: { bookingId: booking.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await s.prisma.replacementOffer.create({ data: { bookingId: booking.id, tripId: '00000000-0000-4000-8000-000000000001', expiresAt: new Date(Date.now() + 3_600_000) } });
      await s.replacement.expireOffers();
      expect((await s.prisma.replacementCase.findUniqueOrThrow({ where: { id: c.id } })).status).toBe('OFFERED'); // il en reste une
      await s.prisma.replacementOffer.updateMany({ where: { bookingId: booking.id, status: 'OFFERED' }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await s.replacement.expireOffers();
      expect(await s.prisma.replacementCase.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({ status: 'REFUNDED', outcome: 'REFUND_EXPIRED' });
      expect(await payment(booking.id)).toMatchObject({ status: 'REFUNDED' });
    });

    it('refus des propositions : la dernière refusée vaut remboursement ; le remboursement peut aussi être demandé', async () => {
      const a = await cancelled({ route: 'south', hourUtc: 6, day: 3 });
      const alt = await mk(await fx.user({ driver: true }), tomorrow(9, 3), 2000);
      await s.replacement.processCase(a.c.id);
      const offer = (await offers(a.booking.id)).find((o) => o.tripId === alt.id)!;
      expect(await s.replacement.decline(a.pax.id, a.booking.id, offer.id)).toMatchObject({ declined: true });
      const left = await s.prisma.replacementOffer.count({ where: { bookingId: a.booking.id, status: 'OFFERED' } });
      if (left === 0) expect(await payment(a.booking.id)).toMatchObject({ status: 'REFUNDED' });
      await s.replacement.requestRefund(a.pax.id, a.booking.id).catch((e) => expect(e).toBeInstanceOf(ConflictException));

      const b = await cancelled({ route: 'south', hourUtc: 6, day: 4 });
      await mk(await fx.user({ driver: true }), tomorrow(9, 4), 2000);
      await s.replacement.processCase(b.c.id);
      expect(await s.replacement.requestRefund(b.pax.id, b.booking.id)).toEqual({ refunded: true });
      expect(await payment(b.booking.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 2000 });
      await expect(s.replacement.requestRefund(b.pax.id, b.booking.id)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('transfert', () => {
    async function withOffer(opts: { oldFare?: number; newFare?: number; day: number }) {
      const ctx = await cancelled({ fare: opts.oldFare ?? 2000, day: opts.day, hourUtc: 6 });
      const d2 = await fx.user({ driver: true });
      const trip2 = await mk(d2, tomorrow(9, opts.day), opts.newFare ?? 2000, 3);
      await s.replacement.processCase(ctx.c.id);
      const offer = (await offers(ctx.booking.id)).find((o) => o.tripId === trip2.id)!;
      return { ...ctx, d2, trip2, offer };
    }

    it('reprend les règles figées de l’ancienne réservation, même si la commission a changé entre-temps', async () => {
      const x = await withOffer({ day: 21 });
      try {
        await s.settings.publishCommission(DEFAULT_COUNTRY_ID, { mode: 'FIXED', value: 500, chargedTo: 'PASSENGER' }, { reason: 'Test de transfert' });
        // Avec la commission du jour (500 FCFA en plus), le transfert exigerait un complément : il n'y en a aucun.
        const res = await s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id);
        expect(res).toMatchObject({ transferred: true, paymentAction: 'MOVED', refundXof: 0, chargedXof: 0 });
        const [before, after] = await Promise.all([
          s.prisma.booking.findUniqueOrThrow({ where: { id: x.booking.id } }),
          s.prisma.booking.findUniqueOrThrow({ where: { id: res.bookingId } }),
        ]);
        expect(after.commissionVersionId).toBe(before.commissionVersionId);
        expect(after.cancellationVersionId).toBe(before.cancellationVersionId);
        expect(after.bookingModeSnapshot).toBe(x.trip2.bookingMode);
        expect(await payment(res.bookingId)).toMatchObject({ passengerPaysXof: 2000, commissionXof: 200 });
      } finally {
        await resetPolicyVersions(s.prisma);
      }
    });

    it('même prix : nouvelle réservation acceptée, places décrémentées, paiement transféré sans nouveau débit, trois notifications', async () => {
      const x = await withOffer({ day: 5 });
      const charges = s.provider.executed.charge;
      const res = await s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id);
      expect(res).toMatchObject({ transferred: true, paymentAction: 'MOVED', refundXof: 0, chargedXof: 0 });
      expect(s.provider.executed.charge).toBe(charges);

      const next = await s.prisma.booking.findUniqueOrThrow({ where: { id: res.bookingId } });
      expect(next).toMatchObject({ tripId: x.trip2.id, passengerId: x.pax.id, status: 'ACCEPTED', seats: 1 });
      expect(await seatsLeft(x.trip2.id)).toBe(2);
      expect(await s.prisma.booking.findUniqueOrThrow({ where: { id: x.booking.id } })).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DRIVER' });
      const moved = await s.prisma.payment.findFirstOrThrow({ where: { bookingId: res.bookingId } });
      expect(moved).toMatchObject({ status: 'HELD', driverId: x.d2.id, passengerPaysXof: 2000 });
      expect(await s.prisma.payment.count({ where: { bookingId: x.booking.id } })).toBe(0);
      expect(await s.prisma.replacementCase.findUniqueOrThrow({ where: { id: x.c.id } })).toMatchObject({ status: 'TRANSFERRED', outcome: 'TRANSFERRED', newBookingId: res.bookingId });
      expect((await offers(x.booking.id)).filter((o) => o.status === 'ACCEPTED')).toHaveLength(1);

      const note = (userId: string, type: string) => s.prisma.notification.count({ where: { userId, type, channel: 'PUSH' } });
      expect(await note(x.pax.id, 'REPLACEMENT_TRANSFERRED')).toBe(1);
      expect(await note(x.d2.id, 'BOOKING_TRANSFERRED_IN')).toBe(1);
      expect(await note(x.driver.id, 'BOOKING_TRANSFERRED_OUT')).toBe(1);

      // À la fin du trajet de remplacement, c'est le nouveau conducteur qui est payé
      await k.runTrip(x.d2.id, x.trip2.id, x.trip2.departureAt);
      expect((await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: moved.id } })).driverId).toBe(x.d2.id);
      // Un second transfert est refusé
      await expect(s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id)).rejects.toBeInstanceOf(ConflictException);
    });

    it('trajet moins cher : paiement transféré et différence remboursée', async () => {
      const x = await withOffer({ newFare: 1200, day: 6 });
      const res = await s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id);
      expect(res).toMatchObject({ paymentAction: 'MOVED_WITH_REFUND', refundXof: 800 });
      const p = await s.prisma.payment.findFirstOrThrow({ where: { bookingId: res.bookingId } });
      expect(p).toMatchObject({ passengerPaysXof: 1200, status: 'HELD' });
      expect(await s.prisma.refund.findMany({ where: { paymentId: p.id } })).toMatchObject([{ amountXof: 800, status: 'PENDING' }]);
    });

    it('trajet plus cher : refusé sans consentement (rien ne bouge), débité de la différence avec consentement', async () => {
      const x = await withOffer({ newFare: 3000, day: 7 });
      const charges = s.provider.executed.charge;
      const error = await s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id).catch((e) => e);
      expect(error.getResponse()).toMatchObject({ code: 'TOPUP_CONSENT_REQUIRED', amountXof: 1000 });
      expect(s.provider.executed.charge).toBe(charges);
      expect(await seatsLeft(x.trip2.id)).toBe(3);
      expect(await payment(x.booking.id)).toMatchObject({ passengerPaysXof: 2000 });

      await expect(s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id, { key: k.key(), method: 'MTN_MOMO', phone: BAD_PHONE })).rejects.toThrow('Rien n’a été débité');
      expect(await payment(x.booking.id)).toMatchObject({ passengerPaysXof: 2000 });

      const res = await s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id, { key: k.key(), method: 'MTN_MOMO', phone: GOOD_PHONE });
      expect(res).toMatchObject({ paymentAction: 'MOVED', chargedXof: 1000 });
      const p = await s.prisma.payment.findFirstOrThrow({ where: { bookingId: res.bookingId } });
      expect(p).toMatchObject({ passengerPaysXof: 3000, driverId: x.d2.id, status: 'HELD' });
      expect(p.passengerPaysXof).toBe(p.driverNetXof + p.commissionXof);
    });

    it('trajet gratuit depuis un trajet payé : remboursement intégral ; depuis un trajet gratuit, jamais vers un trajet payant', async () => {
      const x = await withOffer({ newFare: 0, day: 8 });
      expect(await s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id)).toMatchObject({ paymentAction: 'REFUNDED_ALL', refundXof: 2000 });

      const free = await cancelled({ fare: 0, day: 9, hourUtc: 6 });
      const paidTrip = await mk(await fx.user({ driver: true }), tomorrow(9, 9), 1500);
      const freeTrip = await mk(await fx.user({ driver: true }), tomorrow(10, 9), 0);
      await s.replacement.processCase(free.c.id);
      const ids = (await offers(free.booking.id)).map((o) => o.tripId);
      expect(ids).toContain(freeTrip.id);
      expect(ids).not.toContain(paidTrip.id);
      const offer = (await offers(free.booking.id)).find((o) => o.tripId === freeTrip.id)!;
      expect(await s.replacementTransfer.transfer(free.pax.id, free.booking.id, offer.id)).toMatchObject({ paymentAction: 'NONE' });
    });

    it('atomique : deux transferts simultanés ne réussissent qu’une fois ; plus de place = rien ne change', async () => {
      const x = await withOffer({ day: 10 });
      const trip3 = await mk(await fx.user({ driver: true }), tomorrow(10, 10), 2000, 3);
      await s.prisma.replacementOffer.create({ data: { bookingId: x.booking.id, tripId: trip3.id, expiresAt: new Date(Date.now() + 3_600_000) } });
      const o3 = (await offers(x.booking.id)).find((o) => o.tripId === trip3.id)!;
      const results = await Promise.allSettled([
        s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id),
        s.replacementTransfer.transfer(x.pax.id, x.booking.id, o3.id),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const taken = (await seatsLeft(x.trip2.id)) + (await seatsLeft(trip3.id));
      expect(taken).toBe(5); // 3 + 3 places, une seule consommée
      expect(await s.prisma.booking.count({ where: { passengerId: x.pax.id, status: 'ACCEPTED' } })).toBe(1);
    });

    it('dernière place prise entre-temps : le transfert échoue proprement et le dossier reste ouvert', async () => {
      const x = await withOffer({ day: 11 });
      await s.prisma.trip.update({ where: { id: x.trip2.id }, data: { seatsAvailable: 0 } });
      await expect(s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id)).rejects.toThrow('Plus assez de places');
      expect(await s.prisma.replacementCase.findUniqueOrThrow({ where: { id: x.c.id } })).toMatchObject({ status: 'OFFERED' });
      expect((await offers(x.booking.id)).find((o) => o.id === x.offer.id)!.status).toBe('OFFERED');
      expect(await payment(x.booking.id)).toMatchObject({ status: 'HELD' });
    });

    it('refuse : proposition expirée, tiers, paiement en litige', async () => {
      const x = await withOffer({ day: 12 });
      const stranger = await fx.user();
      await expect(s.replacementTransfer.transfer(stranger.id, x.booking.id, x.offer.id)).rejects.toThrow('Aucune recherche');
      const admin = await fx.admin('FINANCE');
      await s.payments.freezePayout(admin.id, (await payment(x.booking.id)).id, 'Litige de test');
      await expect(s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id)).rejects.toThrow('litige');
      await s.payments.releaseDispute(admin.id, (await payment(x.booking.id)).id);
      await s.prisma.replacementOffer.update({ where: { id: x.offer.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await expect(s.replacementTransfer.transfer(x.pax.id, x.booking.id, x.offer.id)).rejects.toThrow('expiré');
    });
  });

  describe('HTTP et suivi', () => {
    it('annuler avec recherche, voir les alternatives, transférer, et suivi administrateur', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await mk(driver, tomorrow(6, 13), 2000);
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await k.pay(pax, booking.id);
      await s.bookings.accept(driver.id, booking.id);
      const alt = await mk(await fx.user({ driver: true }), tomorrow(9, 13), 2000);
      const dAuth = await http.auth(driver.id);
      const pAuth = await http.auth(pax.id);

      await http.api().post(`/api/v1/trips/${trip.id}/cancel-with-search`).set('Authorization', await http.auth(pax.id)).expect(404);
      const cancel = await http.api().post(`/api/v1/trips/${trip.id}/cancel-with-search`).set('Authorization', dAuth).expect(200);
      expect(cancel.body).toMatchObject({ cancelled: true, searching: 1 });

      const list = await http.api().get(`/api/v1/trips/search-alternatives/${booking.id}`).set('Authorization', pAuth).expect(200);
      const offer = list.body.offers.find((o: any) => o.tripId === alt.id);
      expect(offer).toBeTruthy();
      expect(JSON.stringify(list.body)).not.toMatch(/\+229|phone/);
      await http.api().get(`/api/v1/trips/search-alternatives/${booking.id}`).set('Authorization', await http.auth(driver.id)).expect(404);

      await http.api().post(`/api/v1/reservations/${booking.id}/transfer`).set('Authorization', pAuth).send({}).expect(400);
      const done = await http.api().post(`/api/v1/reservations/${booking.id}/transfer`).set('Authorization', pAuth).send({ offerId: offer.offerId }).expect(200);
      expect(done.body).toMatchObject({ transferred: true, paymentAction: 'MOVED' });

      const support = await http.auth((await fx.admin('SUPPORT')).id);
      const admin = await http.api().get('/api/v1/admin/replacements?status=TRANSFERRED').set('Authorization', support).expect(200);
      expect(admin.body.items.find((i: any) => i.bookingId === booking.id)).toMatchObject({ outcome: 'TRANSFERRED', passengerFirstName: expect.any(String) });
      expect(admin.body.summary.TRANSFERRED).toBeGreaterThanOrEqual(1);
      await http.api().get('/api/v1/admin/replacements').set('Authorization', pAuth).expect(403);
    });

    it('un conducteur peut déclarer son trajet indisponible', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await mk(driver, tomorrow(6, 14), 0);
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, booking.id);
      await http.api().post(`/api/v1/trips/${trip.id}/unavailable`).set('Authorization', await http.auth(driver.id)).send({ note: 'Panne' }).expect(200);
      expect(await s.prisma.replacementCase.findUniqueOrThrow({ where: { bookingId: booking.id } })).toMatchObject({ reason: 'DRIVER_UNAVAILABLE', status: 'SEARCHING' });
    });
  });
});
