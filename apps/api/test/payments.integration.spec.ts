/** Paiement Mobile Money avec séquestre : idempotence, concurrence, libération et reversements — sur PostGIS réel. */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DEFAULT_COMMISSION } from '../src/payments/money';
import { Fixture, buildServices, resetPolicyVersions } from './helpers';
import { BAD_PHONE, GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Paiement et séquestre (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);

  beforeAll(async () => {
    await s.prisma.$connect();
    await resetPolicyVersions(s.prisma);
  });
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: { in: ['payouts.delayHours', 'payments.enabled'] } } });
    await fx.cleanup();
    await resetPolicyVersions(s.prisma);
    await s.prisma.$disconnect();
  });
  afterEach(async () => {
    await resetPolicyVersions(s.prisma);
    await s.settings.set('payments.enabled', true);
  });

  describe('devis et réservation', () => {
    it('affiche prix, commission et total avant de réserver, dans le devis comme dans le détail du trajet', async () => {
      const { driver, trip } = await k.trip({ price: 2000 });
      const quote = await s.payments.quote(trip.id, 2);
      expect(quote).toMatchObject({ priceXof: 2000, subtotalXof: 4000, commissionXof: 400, passengerPaysXof: 4000, driverNetXof: 3600, paymentRequired: true });
      const detail = await s.trips.detail(trip.id, driver.id);
      expect(detail.pricing).toMatchObject({ priceXof: 2000, commissionXof: 200, passengerPaysXof: 2000 });
      expect(detail.pricing.cancellationPolicy.tiers.length).toBeGreaterThan(0);
    });

    it('crée la réservation en attente de paiement : le conducteur n’est ni notifié ni informé', async () => {
      const { driver, trip } = await k.trip();
      const { booking } = await k.book(trip.id);
      expect(booking.status).toBe('AWAITING_PAYMENT');
      expect(booking.expiresAt!.getTime() - Date.now()).toBeLessThanOrEqual(15 * 60_000 + 1000);
      expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBe(0);
      expect(await s.bookings.forTrip(driver.id, trip.id)).toHaveLength(0);
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(3);
    });

    it('un trajet gratuit n’appelle aucun paiement : la demande part directement au conducteur', async () => {
      const { driver, trip } = await k.trip({ price: 0 });
      const { pax, booking } = await k.book(trip.id);
      expect(booking.status).toBe('PENDING');
      expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBe(1);
      await expect(k.pay(pax, booking.id)).rejects.toBeInstanceOf(ConflictException);
      expect(await s.prisma.payment.count({ where: { bookingId: booking.id } })).toBe(0);
    });

    it('sans paiement intégré (interrupteur coupé), la réservation d’un trajet payant part directement au conducteur', async () => {
      await s.settings.set('payments.enabled', false);
      const { trip } = await k.trip({ price: 1500 });
      const { booking } = await k.book(trip.id);
      expect(booking.status).toBe('PENDING');
    });

    it('relancer la demande pendant l’attente renvoie la même réservation', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const again = await s.bookings.create(pax.id, { tripId: trip.id });
      expect(again.id).toBe(booking.id);
    });
  });

  describe('paiement', () => {
    it('place les fonds en séquestre, transmet la demande au conducteur et journalise sans stocker le numéro', async () => {
      const { driver, pax, booking, outcome } = await k.paid({ price: 2000 });
      expect(outcome).toMatchObject({ status: 'HELD', bookingStatus: 'PENDING', amounts: { passengerPaysXof: 2000, commissionXof: 200, driverNetXof: 1800 } });
      const payment = await k.payment(booking.id);
      expect(payment.status).toBe('HELD');
      expect(payment.heldAt).not.toBeNull();
      expect(payment.passengerPaysXof - payment.driverNetXof).toBe(payment.commissionXof);
      expect(payment.payerPhoneMasked).toMatch(/^\*+0001$/);
      expect(JSON.stringify(payment)).not.toContain(GOOD_PHONE.slice(1));
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('PENDING');
      expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBe(1);
      expect(await k.queued(pax.id, 'PAYMENT_CONFIRMED')).toBe(1);
      const ledger = await s.prisma.ledgerEntry.findMany({ where: { paymentId: payment.id } });
      expect(ledger).toMatchObject([{ type: 'PAYMENT', amountXof: 2000 }]);
    });

    it('applique l’acceptation automatique du conducteur une fois payé', async () => {
      const { driver, trip } = await k.trip();
      await s.prisma.userPreference.update({ where: { userId: driver.id }, data: { autoAccept: true } });
      const { pax, booking } = await k.book(trip.id);
      await k.pay(pax, booking.id);
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('ACCEPTED');
    });

    it('impose l’en-tête Idempotency-Key', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      await expect(s.payments.process(pax.id, undefined, { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.payments.process(pax.id, 'court', { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('même clé = même réponse, sans second débit', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const key = k.key();
      const before = s.provider.executed.charge;
      const first = await k.pay(pax, booking.id, GOOD_PHONE, key);
      const second = await k.pay(pax, booking.id, GOOD_PHONE, key);
      expect(second).toEqual(first);
      expect(s.provider.executed.charge - before).toBe(1);
      expect(await s.prisma.payment.count({ where: { bookingId: booking.id } })).toBe(1);
    });

    it('une clé différente sur une réservation déjà payée est refusée : double paiement impossible', async () => {
      const { pax, booking } = await k.paid();
      const before = s.provider.executed.charge;
      await expect(k.pay(pax, booking.id)).rejects.toThrow('déjà payée');
      expect(s.provider.executed.charge).toBe(before);
    });

    it('20 appels simultanés avec la même clé ne débitent qu’une fois et renvoient tous la même réponse', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const key = k.key();
      const before = s.provider.executed.charge;
      const results = await Promise.all(Array.from({ length: 20 }, () => k.pay(pax, booking.id, GOOD_PHONE, key)));
      expect(s.provider.executed.charge - before).toBe(1);
      expect(new Set(results.map((r) => r.paymentId)).size).toBe(1);
      expect(results.every((r) => r.status === 'HELD')).toBe(true);
      expect(await s.prisma.payment.count({ where: { bookingId: booking.id } })).toBe(1);
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: results[0].paymentId, type: 'PAYMENT' } })).toBe(1);
    });

    it('20 appels simultanés avec des clés différentes ne débitent qu’une fois (index unique sur le paiement actif)', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const before = s.provider.executed.charge;
      const results = await Promise.allSettled(Array.from({ length: 20 }, () => k.pay(pax, booking.id)));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(s.provider.executed.charge - before).toBe(1);
      expect(await s.prisma.payment.count({ where: { bookingId: booking.id, status: { in: ['PENDING', 'HELD'] } } })).toBe(1);
    });

    it('une clé déjà utilisée par quelqu’un d’autre est refusée', async () => {
      const a = await k.book((await k.trip()).trip.id);
      const b = await k.trip();
      const other = await k.book(b.trip.id);
      const key = k.key();
      await k.pay(a.pax, a.booking.id, GOOD_PHONE, key);
      await expect(k.pay(other.pax, other.booking.id, GOOD_PHONE, key)).rejects.toBeInstanceOf(ConflictException);
    });

    it('un autre passager ne peut pas payer la réservation', async () => {
      const { trip } = await k.trip();
      const { booking } = await k.book(trip.id);
      const stranger = await fx.user();
      await expect(k.pay(stranger, booking.id)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('un échec du fournisseur notifie le passager, ne prélève rien et permet de relancer avec une NOUVELLE clé', async () => {
      const { driver, trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const failedKey = k.key();
      const failed = await k.pay(pax, booking.id, BAD_PHONE, failedKey);
      expect(failed).toMatchObject({ status: 'FAILED', bookingStatus: 'AWAITING_PAYMENT' });
      expect(await k.queued(pax.id, 'PAYMENT_FAILED')).toBe(1);
      expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBe(0);
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: failed.paymentId } })).toBe(0);

      expect(await k.pay(pax, booking.id, BAD_PHONE, failedKey)).toEqual(failed); // même clé : même réponse, pas de nouvelle tentative
      const retry = await k.pay(pax, booking.id, GOOD_PHONE);
      expect(retry.status).toBe('HELD');
      expect(retry.paymentId).not.toBe(failed.paymentId);
      expect(await s.prisma.payment.count({ where: { bookingId: booking.id } })).toBe(2);
    });

    it('une panne du fournisseur est traitée comme un échec et ne laisse pas de paiement en suspens', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      s.provider.failures.charge = 1;
      const outcome = await k.pay(pax, booking.id);
      expect(outcome.status).toBe('FAILED');
      expect(await s.prisma.payment.count({ where: { bookingId: booking.id, status: 'PENDING' } })).toBe(0);
    });

    it('commission à la charge du passager : total = prix + commission, net conducteur = prix', async () => {
      await s.settings.set('commission', { mode: 'FIXED', value: 150, chargedTo: 'PASSENGER' });
      const { booking } = await k.paid({ price: 1000 });
      const payment = await k.payment(booking.id);
      expect(payment).toMatchObject({ subtotalXof: 1000, commissionXof: 150, passengerPaysXof: 1150, driverNetXof: 1000 });
      expect(payment.passengerPaysXof - payment.driverNetXof).toBe(payment.commissionXof);
    });

    it('fige les montants au moment du paiement : un changement de commission ne touche pas un paiement déjà fait', async () => {
      const { booking } = await k.paid({ price: 2000 });
      await s.settings.set('commission', { mode: 'PERCENT', value: 30, chargedTo: 'DRIVER' });
      expect(await k.payment(booking.id)).toMatchObject({ commissionXof: 200, driverNetXof: 1800 });
      const next = await k.paid({ price: 2000 });
      expect(await k.payment(next.booking.id)).toMatchObject({ commissionXof: 600, driverNetXof: 1400 });
    });
  });

  describe('expiration sans prélèvement', () => {
    it('une réservation sans paiement expire au bout de 15 min, sans rien prélever', async () => {
      const { pax, booking } = await k.book((await k.trip()).trip.id);
      expect(await s.jobs.expireAwaitingPayment(new Date(Date.now() + 10 * 60_000))).toBe(0);
      expect(await s.jobs.expireAwaitingPayment(new Date(Date.now() + 20 * 60_000))).toBeGreaterThanOrEqual(1);
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('EXPIRED');
      expect(await s.prisma.payment.count({ where: { bookingId: booking.id } })).toBe(0);
      expect(await k.queued(pax.id, 'PAYMENT_EXPIRED')).toBe(1);
      await expect(k.pay(pax, booking.id)).rejects.toBeInstanceOf(ConflictException);
    });

    it('ne touche pas une réservation dont le paiement est en séquestre', async () => {
      const { booking } = await k.paid();
      await s.prisma.booking.update({ where: { id: booking.id }, data: { status: 'AWAITING_PAYMENT', expiresAt: new Date(Date.now() - 1000) } });
      await s.jobs.expireAwaitingPayment();
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('AWAITING_PAYMENT');
    });

    it('un paiement débité alors que la réservation vient d’expirer est remboursé aussitôt', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      // Course simulée : la réservation expire pendant l'appel au fournisseur.
      const original = s.provider.charge.bind(s.provider);
      s.provider.charge = async (r) => {
        await s.prisma.booking.update({ where: { id: booking.id }, data: { status: 'EXPIRED' } });
        return original(r);
      };
      try {
        const outcome = await k.pay(pax, booking.id);
        expect(outcome).toMatchObject({ status: 'REFUNDED', bookingStatus: 'EXPIRED' });
      } finally {
        s.provider.charge = original;
      }
      const payment = await k.payment(booking.id);
      expect(payment.status).toBe('REFUNDED');
      expect(await s.prisma.refund.count({ where: { paymentId: payment.id, status: 'PENDING' } })).toBe(1);
    });

    it('un paiement resté en cours trop longtemps repasse en échec pour permettre un nouvel essai', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const stuck = await s.prisma.payment.create({
        data: {
          bookingId: booking.id, payerId: pax.id, driverId: trip.driverId, subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000,
          driverNetXof: 1800, method: 'MTN_MOMO', provider: 'stub', idempotencyKey: k.key(), createdAt: new Date(Date.now() - 3_600_000),
        },
      });
      expect(await s.settlement.failStalePayments()).toBeGreaterThanOrEqual(1);
      expect((await s.prisma.payment.findUniqueOrThrow({ where: { id: stuck.id } })).status).toBe('FAILED');
      expect((await k.pay(pax, booking.id)).status).toBe('HELD');
    });
  });

  describe('fin de trajet, séquestre et reversement', () => {
    it('libère les fonds, enregistre la commission et programme le reversement après le délai', async () => {
      const { driver, trip, booking } = await k.accepted({ price: 2000 });
      const result = await k.runTrip(driver.id, trip.id, trip.departureAt);
      expect(result.completed).toBe(true);
      const payment = await k.payment(booking.id);
      expect(payment.status).toBe('RELEASED');
      const payout = await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } });
      expect(payout).toMatchObject({ status: 'PENDING', amountXof: 1800, driverId: driver.id });
      expect(payout.scheduledFor.getTime() - Date.now()).toBeGreaterThan(23 * 3_600_000);
      expect(await s.prisma.ledgerEntry.findMany({ where: { paymentId: payment.id, type: 'COMMISSION' } })).toMatchObject([{ amountXof: 200 }]);
    });

    it('exécute les reversements échus une seule fois, jamais plus que le collecté', async () => {
      const { driver, trip, booking } = await k.accepted({ price: 2000 });
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      const payment = await k.payment(booking.id);
      const before = s.provider.executed.payout;

      const only = { paymentIds: [payment.id] };
      expect(await s.settlement.processPayouts(new Date(), 25, only)).toEqual({ paid: 0, failed: 0 }); // pas encore échu
      const due = k.hours(new Date(), 30);
      const runs = await Promise.all(Array.from({ length: 5 }, () => s.settlement.processPayouts(due, 25, only)));
      expect(runs.reduce((n, r) => n + r.paid, 0)).toBe(1);
      expect(s.provider.executed.payout - before).toBe(1);
      expect(await s.settlement.processPayouts(due, 25, only)).toEqual({ paid: 0, failed: 0 });

      const payout = await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } });
      expect(payout.status).toBe('PAID');
      expect(payout.amountXof).toBeLessThanOrEqual(payment.passengerPaysXof - payment.commissionXof);
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: payment.id, type: 'PAYOUT' } })).toBe(1);
      expect(await k.queued(driver.id, 'PAYOUT_RECEIVED')).toBe(1);
    });

    it('refuse un reversement supérieur au montant collecté', async () => {
      const { driver, trip, booking } = await k.accepted({ price: 2000 });
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      const payment = await k.payment(booking.id);
      await s.prisma.payout.update({ where: { paymentId: payment.id }, data: { amountXof: payment.driverNetXof + 1 } });
      const before = s.provider.executed.payout;
      expect(await s.settlement.processPayouts(k.hours(new Date(), 30), 25, { paymentIds: [payment.id] })).toMatchObject({ paid: 0, failed: 1 });
      expect(s.provider.executed.payout).toBe(before);
      expect((await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).status).toBe('FAILED');
    });

    it('reprend un reversement après une panne du fournisseur, avec la même clé', async () => {
      const { driver, trip, booking } = await k.accepted({ price: 2000 });
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      const payment = await k.payment(booking.id);
      s.provider.failures.payout = 1;
      const t0 = k.hours(new Date(), 30);
      const only = { paymentIds: [payment.id] };
      expect(await s.settlement.processPayouts(t0, 25, only)).toMatchObject({ paid: 0, failed: 1 });
      expect((await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).status).toBe('PENDING');
      expect(await s.settlement.processPayouts(t0, 25, only)).toMatchObject({ paid: 0 }); // délai de reprise non écoulé
      expect(await s.settlement.processPayouts(k.hours(t0, 1), 25, only)).toMatchObject({ paid: 1 });
    });

    it('ignore un reversement gelé en litige et le libère à la levée du litige', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, trip, booking } = await k.accepted({ price: 2000 });
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      const payment = await k.payment(booking.id);

      expect(await s.payments.freezePayout(finance.id, payment.id, 'Montant contesté')).toMatchObject({ payoutStatus: 'FROZEN' });
      const before = s.provider.executed.payout;
      const only = { paymentIds: [payment.id] };
      expect(await s.settlement.processPayouts(k.hours(new Date(), 60), 25, only)).toEqual({ paid: 0, failed: 0 });
      expect(s.provider.executed.payout).toBe(before);

      expect(await s.payments.releaseDispute(finance.id, payment.id)).toMatchObject({ payoutStatus: 'PENDING' });
      expect(await s.settlement.processPayouts(k.hours(new Date(), 60), 25, only)).toMatchObject({ paid: 1 });
      expect(await s.prisma.auditLog.count({ where: { actorId: finance.id, action: { startsWith: 'FINANCE_' } } })).toBe(2);
    });

    it('un paiement en litige avant la fin du trajet reste gelé, puis est libéré à la levée du litige', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, trip, booking } = await k.accepted({ price: 2000 });
      const payment = await k.payment(booking.id);
      expect(await s.payments.freezePayout(finance.id, payment.id, 'Signalement')).toMatchObject({ paymentStatus: 'DISPUTED' });
      expect(await k.queued(driver.id, 'PAYMENT_DISPUTED')).toBe(1);
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      expect((await k.payment(booking.id)).status).toBe('DISPUTED');
      expect(await s.prisma.payout.count({ where: { paymentId: payment.id } })).toBe(0);

      expect(await s.payments.releaseDispute(finance.id, payment.id)).toMatchObject({ paymentStatus: 'RELEASED', payoutStatus: 'PENDING' });
      expect(await s.prisma.payout.count({ where: { paymentId: payment.id } })).toBe(1);
      await expect(s.payments.releaseDispute(finance.id, payment.id)).rejects.toBeInstanceOf(ConflictException);
    });

    it('un litige classé avant le départ remet les fonds en séquestre', async () => {
      const finance = await fx.admin('FINANCE');
      const { booking } = await k.accepted();
      const payment = await k.payment(booking.id);
      await s.payments.freezePayout(finance.id, payment.id, 'Doute');
      expect(await s.payments.releaseDispute(finance.id, payment.id)).toMatchObject({ paymentStatus: 'HELD' });
    });

    it('ne gèle rien pour un paiement sans fonds ni reversement', async () => {
      const finance = await fx.admin('FINANCE');
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const failed = await k.pay(pax, booking.id, BAD_PHONE);
      await expect(s.payments.freezePayout(finance.id, failed.paymentId, 'x')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('30 réservations simultanées de la dernière place', () => {
    it('une seule est acceptée ; les 29 autres sont refusées puis remboursées intégralement', async () => {
      const { driver, trip } = await k.trip({ price: 1000, seats: 1 });
      const people = await Promise.all(Array.from({ length: 30 }, () => fx.user()));
      const bookings = await Promise.all(people.map((p) => s.bookings.create(p.id, { tripId: trip.id })));
      const outcomes = await Promise.all(bookings.map((b, i) => k.pay(people[i], b.id)));
      expect(outcomes.every((o) => o.status === 'HELD')).toBe(true);

      const accepts = await Promise.allSettled(bookings.map((b) => s.bookings.accept(driver.id, b.id)));
      expect(accepts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(0);

      const pending = await s.prisma.booking.findMany({ where: { tripId: trip.id, status: 'PENDING' } });
      expect(pending).toHaveLength(29);
      for (const b of pending) await s.bookings.reject(driver.id, b.id);
      expect(await s.prisma.payment.count({ where: { booking: { tripId: trip.id }, status: 'HELD' } })).toBe(1);
      expect(await s.prisma.payment.count({ where: { booking: { tripId: trip.id }, status: 'REFUNDED' } })).toBe(29);
      expect(await s.prisma.refund.count({ where: { payment: { booking: { tripId: trip.id } }, amountXof: 1000 } })).toBe(29);
    }, 120_000);
  });
});
