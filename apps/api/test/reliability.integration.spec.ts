/** Sécurité et fiabilité (spécification 14) : concurrence, résilience, états, historiques et tableau de sécurité — PostGIS réel. */
import { ConflictException } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { bootApp } from './http-kit';
import { GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Concurrence, résilience et tableau de sécurité (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  let http: Awaited<ReturnType<typeof bootApp>>;
  jest.setTimeout(240_000);

  beforeAll(async () => {
    await s.prisma.$connect();
    http = await bootApp(s);
  });
  afterAll(async () => {
    await http.app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const tripRow = (id: string) => s.prisma.trip.findUniqueOrThrow({ where: { id } });

  /** Crée `n` passagers directement en base (rapide) ; ils sont nettoyés avec la fixture. */
  async function crowd(n: number) {
    const tag = (Date.now() % 1e6).toString().padStart(6, '0');
    const data = Array.from({ length: n }, (_, i) => ({ phone: `+22987${tag}${String(i).padStart(3, '0')}`, firstName: `P${i}` }));
    await s.prisma.user.createMany({ data });
    const users = await s.prisma.user.findMany({ where: { phone: { in: data.map((d) => d.phone) } }, select: { id: true } });
    fx.userIds.push(...users.map((u) => u.id));
    return users;
  }

  describe('concurrence', () => {
    it('200 demandes simultanées pour la dernière place avec acceptation automatique : une seule gagne, aucun compteur négatif', async () => {
      const driver = await fx.user({ driver: true });
      await s.prisma.userPreference.update({ where: { userId: driver.id }, data: { autoAccept: true } });
      const trip = await fx.trip(driver, 1, 5);
      const people = await crowd(200);

      const results = await Promise.allSettled(people.map((p) => s.bookings.create(p.id, { tripId: trip.id })));
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(0);

      const after = await tripRow(trip.id);
      expect(after.seatsAvailable).toBe(0);
      expect(await s.prisma.booking.count({ where: { tripId: trip.id, status: 'ACCEPTED' } })).toBe(1);
      expect(await s.prisma.booking.count({ where: { tripId: trip.id, status: 'PENDING' } })).toBe(199);
    });

    it('200 acceptations simultanées du conducteur pour une seule place : une seule passe', async () => {
      const driver = await fx.user({ driver: true });
      const trip = await fx.trip(driver, 1, 5);
      const people = await crowd(200);
      const bookings = await Promise.all(people.map((p) => s.bookings.create(p.id, { tripId: trip.id })));

      const results = await Promise.allSettled(bookings.map((b) => s.bookings.accept(driver.id, b.id)));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await tripRow(trip.id)).seatsAvailable).toBe(0);
      expect(await s.prisma.booking.count({ where: { tripId: trip.id, status: 'ACCEPTED' } })).toBe(1);
    });

    it('double acceptation de la même demande : places décomptées une seule fois', async () => {
      const driver = await fx.user({ driver: true });
      const trip = await fx.trip(driver, 3, 5);
      const pax = await fx.user();
      const booking = await s.bookings.create(pax.id, { tripId: trip.id, seats: 2 });
      const results = await Promise.allSettled([s.bookings.accept(driver.id, booking.id), s.bookings.accept(driver.id, booking.id), s.bookings.accept(driver.id, booking.id)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await tripRow(trip.id)).seatsAvailable).toBe(1);
    });

    it('annulation simultanée par le passager et le conducteur : une seule est appliquée, places rendues une fois, un seul remboursement', async () => {
      const { driver, pax, booking, trip } = await k.accepted({ price: 2000 });
      expect((await tripRow(trip.id)).seatsAvailable).toBe(2);
      const results = await Promise.allSettled([s.bookings.cancel(pax.id, booking.id), s.bookings.cancel(driver.id, booking.id)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const failed = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
      expect(failed.reason).toBeInstanceOf(ConflictException);
      expect((await tripRow(trip.id)).seatsAvailable).toBe(3);
      const payment = await k.payment(booking.id);
      expect(await s.prisma.refund.count({ where: { paymentId: payment.id } })).toBeLessThanOrEqual(1);
      expect(payment.refundedXof).toBeLessThanOrEqual(payment.passengerPaysXof);
    });

    it('annulation du trajet par le conducteur en même temps que des annulations de passagers : jamais de compteur négatif', async () => {
      const { driver, pax, booking, trip } = await k.accepted({ price: 2000 });
      await Promise.allSettled([s.trips.cancel(driver.id, trip.id), s.bookings.cancel(pax.id, booking.id)]);
      const after = await tripRow(trip.id);
      expect(after.seatsAvailable).toBeGreaterThanOrEqual(0);
      expect(after.seatsAvailable).toBeLessThanOrEqual(after.seatsTotal);
      expect((await k.payment(booking.id)).status).toBe('REFUNDED');
      expect(await s.prisma.refund.count({ where: { paymentId: (await k.payment(booking.id)).id } })).toBe(1);
    });

    it('vingt paiements simultanés avec la même clé : un seul débit', async () => {
      const { trip } = await k.trip({ price: 1500 });
      const pax = await fx.user();
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      const key = k.key();
      const before = s.provider.executed.charge;
      const outcomes = await Promise.all(Array.from({ length: 20 }, () => s.payments.process(pax.id, key, { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE })));
      expect(new Set(outcomes.map((o) => o.paymentId)).size).toBe(1);
      expect(s.provider.executed.charge - before).toBe(1);
    });
  });

  describe('résilience', () => {
    it('paiement interrompu puis relancé : échec propre, réservation en attente de paiement, nouvelle tentative possible', async () => {
      const { trip } = await k.trip({ price: 2000 });
      const pax = await fx.user();
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });

      const original = s.provider.charge.bind(s.provider);
      let down = true;
      (s.provider as any).charge = async (...args: Parameters<typeof original>) => {
        if (down) throw new Error('connexion perdue');
        return original(...args);
      };
      try {
        const first = await k.pay(pax, booking.id);
        expect(first).toMatchObject({ status: 'FAILED', bookingStatus: 'AWAITING_PAYMENT', failureReason: 'Le service de paiement ne répond pas' });
        expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('AWAITING_PAYMENT');
        expect(await s.prisma.ledgerEntry.count({ where: { paymentId: first.paymentId } })).toBe(0);

        down = false;
        const retry = await k.pay(pax, booking.id); // nouvelle clé
        expect(retry).toMatchObject({ status: 'HELD', bookingStatus: 'PENDING' });
        expect(await s.prisma.ledgerEntry.count({ where: { paymentId: retry.paymentId, type: 'PAYMENT' } })).toBe(1);
      } finally {
        (s.provider as any).charge = original;
      }
    });

    it('panne du fournisseur : la réservation reste en attente de paiement, puis expire sans aucun prélèvement', async () => {
      const { trip } = await k.trip({ price: 2000 });
      const pax = await fx.user();
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      const original = s.provider.charge.bind(s.provider);
      (s.provider as any).charge = async () => {
        throw new Error('fournisseur indisponible');
      };
      const executedBefore = s.provider.executed.charge;
      try {
        const outcome = await k.pay(pax, booking.id);
        expect(outcome.status).toBe('FAILED');
      } finally {
        (s.provider as any).charge = original;
      }
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('AWAITING_PAYMENT');
      expect(await s.jobs.expireAwaitingPayment(new Date(Date.now() + 20 * 60_000))).toBeGreaterThanOrEqual(1);
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('EXPIRED');
      const payments = await s.prisma.payment.findMany({ where: { bookingId: booking.id } });
      expect(payments.every((p) => p.status === 'FAILED')).toBe(true);
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: { in: payments.map((p) => p.id) } } })).toBe(0);
      expect(s.provider.executed.charge).toBe(executedBefore); // rien n'a été débité chez le fournisseur
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'PAYMENT_EXPIRED', channel: 'PUSH' } })).toBe(1);
    });

    it('serveur interrompu pendant un paiement (ligne restée « en cours ») : déclaré échoué, le passager peut réessayer', async () => {
      const { trip } = await k.trip({ price: 2000 });
      const pax = await fx.user();
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      const stuck = await s.prisma.payment.create({
        data: {
          bookingId: booking.id, payerId: pax.id, driverId: trip.driverId, subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000, driverNetXof: 1800,
          method: 'MTN_MOMO', provider: 'stub', idempotencyKey: k.key(), createdAt: new Date(Date.now() - 30 * 60_000),
        },
      });
      expect(await s.settlement.failStalePayments()).toBeGreaterThanOrEqual(1);
      expect((await s.prisma.payment.findUniqueOrThrow({ where: { id: stuck.id } })).status).toBe('FAILED');
      expect(await k.pay(pax, booking.id)).toMatchObject({ status: 'HELD' });
    });
  });

  describe('transitions d’état', () => {
    it('aucun retour en arrière : états finaux de réservation et de trajet', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver, 3, 5);
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.reject(driver.id, booking.id);
      await expect(s.bookings.accept(driver.id, booking.id)).rejects.toThrow('refusée');
      await expect(s.bookings.cancel(pax.id, booking.id)).rejects.toBeInstanceOf(ConflictException);
      await expect(s.bookings.reject(driver.id, booking.id)).rejects.toBeInstanceOf(ConflictException);

      await s.trips.cancel(driver.id, trip.id);
      await expect(s.bookings.startTrip(driver.id, trip.id)).rejects.toBeInstanceOf(ConflictException);
      await expect(s.bookings.completeTrip(driver.id, trip.id)).rejects.toBeInstanceOf(ConflictException);
      expect((await tripRow(trip.id)).status).toBe('CANCELLED');
    });

    it('un trajet terminé ne s’annule pas, un trajet non démarré ne se termine pas', async () => {
      const { driver, trip } = await k.accepted({ price: 1000 });
      await expect(s.bookings.completeTrip(driver.id, trip.id)).rejects.toThrow("pas en cours");
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      await expect(s.trips.cancel(driver.id, trip.id)).rejects.toThrow('plus annulable');
      await expect(s.bookings.startTrip(driver.id, trip.id)).rejects.toBeInstanceOf(ConflictException);
      expect((await tripRow(trip.id)).status).toBe('COMPLETED');
    });
  });

  describe('historiques (12.1 et 12.2)', () => {
    it('trajets du conducteur : revenus depuis les paiements et reversements ; réservations du passager : montants payés', async () => {
      const { driver, pax, booking, trip } = await k.accepted({ price: 2000 });
      const history = (await s.prisma.trip.findUnique({ where: { id: trip.id } }))!;
      const before = await new (await import('../src/trips/trip-lifecycle.service')).TripLifecycleService(s.prisma, s.trips, s.settings).history(driver.id, {});
      expect(before.items.find((t) => t.id === trip.id)?.earnings).toEqual({ earnedXof: 0, paidOutXof: 0, pendingXof: 1800 });

      await k.runTrip(driver.id, trip.id, history.departureAt);
      const lifecycle = new (await import('../src/trips/trip-lifecycle.service')).TripLifecycleService(s.prisma, s.trips, s.settings);
      const after = (await lifecycle.history(driver.id, {})).items.find((t) => t.id === trip.id)!;
      expect(after.earnings).toEqual({ earnedXof: 1800, paidOutXof: 0, pendingXof: 0 });
      await s.settlement.processPayouts(new Date(Date.now() + 48 * 3_600_000), 25, { paymentIds: [(await k.payment(booking.id)).id] });
      expect((await lifecycle.history(driver.id, {})).items.find((t) => t.id === trip.id)!.earnings).toEqual({ earnedXof: 1800, paidOutXof: 1800, pendingXof: 0 });

      const bookingHistory = await new (await import('../src/bookings/booking-history.service')).BookingHistoryService(s.prisma).history(pax.id, {});
      const item = bookingHistory.items.find((b) => b.id === booking.id)!;
      expect(item.payment).toMatchObject({ status: 'RELEASED', paidXof: 2000, totalXof: 2000, refundedXof: 0 });
      expect(item.paymentStatus).toBe('RELEASED');
      expect(JSON.stringify(item)).not.toMatch(/\+229/);
    });

    it('un passager remboursé voit 0 payé ; le conducteur ne voit que le statut du paiement dans la liste des réservations', async () => {
      const { driver, pax, booking, trip } = await k.paid({ price: 1000 });
      await s.bookings.cancel(pax.id, booking.id);
      const history = await new (await import('../src/bookings/booking-history.service')).BookingHistoryService(s.prisma).history(pax.id, {});
      expect(history.items.find((b) => b.id === booking.id)!.payment).toMatchObject({ status: 'REFUNDED', paidXof: 0, refundedXof: 1000 });
      const forDriver = await s.bookings.forTrip(driver.id, trip.id);
      expect(forDriver[0]).toMatchObject({ payments: [{ status: 'REFUNDED' }] });
      expect(JSON.stringify(forDriver)).not.toMatch(/passengerPays|\+229/);
      const mine = await s.bookings.mine(pax.id);
      expect(mine.find((b) => b.id === booking.id)!.payments[0]).toMatchObject({ status: 'REFUNDED', refundedXof: 1000 });
    });
  });

  describe('tableau de sécurité', () => {
    it('réservé au super-administrateur et signale paiements en échec, litiges et reversements gelés', async () => {
      const { pax, booking } = await k.accepted({ price: 2000 });
      const finance = await fx.admin('FINANCE');
      await s.payments.freezePayout(finance.id, (await k.payment(booking.id)).id, 'Litige de test');
      // Trois échecs de paiement pour le même payeur
      const { trip } = await k.trip({ price: 1000 });
      const badPayer = await fx.user();
      const b = await s.bookings.create(badPayer.id, { tripId: trip.id });
      for (let i = 0; i < 3; i++) await k.pay(badPayer, b.id, '+22997000000');

      const root = await fx.admin('SUPER_ADMIN');
      const res = await http.api().get('/api/v1/admin/security/summary').set('Authorization', await http.auth(root.id)).expect(200);
      const codes = res.body.anomalies.map((a: any) => a.code);
      expect(codes).toEqual(expect.arrayContaining(['DISPUTES_OPEN', 'PAYMENT_FAILURES_RECURRING']));
      expect(res.body.metrics.recurringFailures.map((r: any) => r.payerId)).toContain(badPayer.id);
      expect(JSON.stringify(res.body)).not.toMatch(/\+229/);
      expect(pax.id).toBeTruthy();

      for (const role of ['FINANCE', 'SUPPORT', 'MODERATION'] as const) {
        const other = await fx.admin(role);
        await http.api().get('/api/v1/admin/security/summary').set('Authorization', await http.auth(other.id)).expect(403);
      }
      await http.api().get('/api/v1/admin/security/summary').set('Authorization', await http.auth(pax.id)).expect(403);
    });
  });
});
