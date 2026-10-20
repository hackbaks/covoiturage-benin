/** Remboursements, annulations, grand livre en écriture seule, historique, reçus et synthèse financière — sur PostGIS réel. */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { DEFAULT_COMMISSION } from '../src/payments/money';
import { Fixture, buildServices, resetPolicyVersions } from './helpers';
import { BAD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Remboursements, annulations et historique (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const only = (paymentId: string) => ({ paymentIds: [paymentId] });

  beforeAll(async () => {
    await s.prisma.$connect();
    await resetPolicyVersions(s.prisma);
  });
  afterAll(async () => {
    await fx.cleanup();
    await resetPolicyVersions(s.prisma);
    await s.prisma.$disconnect();
  });
  afterEach(() => resetPolicyVersions(s.prisma));

  describe('remboursement intégral', () => {
    it('refus du conducteur : remboursement mis en file, puis versé une seule fois, avec écriture au grand livre', async () => {
      const { driver, pax, booking } = await k.paid({ price: 2000 });
      await s.bookings.reject(driver.id, booking.id);
      const payment = await k.payment(booking.id);
      expect(payment).toMatchObject({ status: 'REFUNDED', refundedXof: 2000 });
      expect(await s.prisma.refund.findMany({ where: { paymentId: payment.id } })).toMatchObject([{ status: 'PENDING', amountXof: 2000 }]);

      const before = s.provider.executed.refund;
      const runs = await Promise.all(Array.from({ length: 5 }, () => s.settlement.processRefunds(new Date(), 25, only(payment.id))));
      expect(runs.reduce((n, r) => n + r.done, 0)).toBe(1);
      expect(s.provider.executed.refund - before).toBe(1);
      expect(await s.prisma.refund.findMany({ where: { paymentId: payment.id } })).toMatchObject([{ status: 'DONE', attempts: 1 }]);
      expect(await s.prisma.ledgerEntry.findMany({ where: { paymentId: payment.id, type: 'REFUND' } })).toMatchObject([{ amountXof: 2000 }]);
      expect(await k.queued(pax.id, 'REFUND_DONE')).toBe(1);
      expect(await s.settlement.processRefunds(new Date(), 25, only(payment.id))).toEqual({ done: 0, failed: 0 });
    });

    it('un échec du fournisseur est repris plus tard (PENDING, FAILED puis DONE)', async () => {
      const { driver, booking } = await k.paid();
      await s.bookings.reject(driver.id, booking.id);
      const payment = await k.payment(booking.id);
      s.provider.failures.refund = 1;
      const now = new Date();
      expect(await s.settlement.processRefunds(now, 25, only(payment.id))).toEqual({ done: 0, failed: 1 });
      expect(await s.prisma.refund.findFirstOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ status: 'FAILED', attempts: 1 });
      expect(await s.settlement.processRefunds(now, 25, only(payment.id))).toEqual({ done: 0, failed: 0 }); // reprise différée
      expect(await s.settlement.processRefunds(k.hours(now, 2), 25, only(payment.id))).toEqual({ done: 1, failed: 0 });
      expect(await s.prisma.refund.findFirstOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ status: 'DONE', attempts: 2 });
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: payment.id, type: 'REFUND' } })).toBe(1);
    });

    it('une demande expirée sans réponse du conducteur est remboursée intégralement', async () => {
      const { booking } = await k.paid();
      await s.jobs.expirePending(k.hours(new Date(), 30));
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('EXPIRED');
      expect(await k.payment(booking.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 2000 });
    });

    it('l’annulation du trajet par le conducteur rembourse tous les passagers, sans pénalité', async () => {
      const { driver, trip, pax, booking } = await k.accepted({ price: 1500 });
      const second = await k.book(trip.id);
      await k.pay(second.pax, second.booking.id);
      const unpaid = await k.book(trip.id, 1);
      const result = await s.trips.cancel(driver.id, trip.id);
      expect(result.cancelled).toBe(true);
      expect(await k.payment(booking.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 1500 });
      expect(await k.payment(second.booking.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 1500 });
      expect(await s.prisma.payout.count({ where: { payment: { booking: { tripId: trip.id } } } })).toBe(0);
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: unpaid.booking.id } })).status).toBe('CANCELLED');
      expect(await s.prisma.payment.count({ where: { bookingId: unpaid.booking.id } })).toBe(0);
      expect(pax.id).toBeTruthy();
    });

    it('un trajet qui n’a jamais démarré est clôturé et ses paiements remboursés', async () => {
      const { booking } = await k.accepted();
      await s.prisma.trip.updateMany({ where: { bookings: { some: { id: booking.id } } }, data: { departureAt: new Date(Date.now() - 8 * 3_600_000) } });
      await s.jobs.closeStaleTrips();
      expect(await k.payment(booking.id)).toMatchObject({ status: 'REFUNDED' });
    });
  });

  describe('annulation par le passager selon la politique', () => {
    const cases = [
      { label: 'plus de 24 h avant le départ : gratuit', hoursBefore: 30, refund: 2000, penalty: 0, status: 'REFUNDED' },
      { label: 'entre 2 h et 24 h : 10 % de pénalité', hoursBefore: 10, refund: 1800, penalty: 200, status: 'PARTIALLY_REFUNDED' },
      { label: 'moins de 2 h : 50 % de pénalité', hoursBefore: 1, refund: 1000, penalty: 1000, status: 'PARTIALLY_REFUNDED' },
    ];
    for (const c of cases) {
      it(c.label, async () => {
        const { driver, trip, pax, booking } = await k.accepted({ price: 2000 });
        const result = await s.bookings.cancel(pax.id, booking.id, new Date(trip.departureAt.getTime() - c.hoursBefore * 3_600_000));
        expect(result).toMatchObject({ cancelled: true, refund: { refundXof: c.refund, penaltyXof: c.penalty } });
        const payment = await k.payment(booking.id);
        expect(payment).toMatchObject({ status: c.status, refundedXof: c.refund });

        const payout = await s.prisma.payout.findUnique({ where: { paymentId: payment.id } });
        const ledger = await s.prisma.ledgerEntry.findMany({ where: { paymentId: payment.id } });
        const sum = (type: string) => ledger.filter((l) => l.type === type).reduce((n, l) => n + l.amountXof, 0);
        if (c.penalty === 0) {
          expect(payout).toBeNull();
        } else {
          // Pénalité versée au conducteur, commission déduite (10 %) : remboursé + conducteur + plateforme = payé.
          const platform = Math.floor((c.penalty * DEFAULT_COMMISSION.value) / 100);
          expect(payout).toMatchObject({ driverId: driver.id, amountXof: c.penalty - platform, status: 'PENDING' });
          expect(sum('PENALTY')).toBe(c.penalty);
          expect(sum('COMMISSION')).toBe(platform);
          expect(c.refund + payout!.amountXof + platform).toBe(2000);
        }
        // Seat libéré.
        expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(3);
      });
    }

    it('le reversement de la pénalité est exécuté une fois, sans dépasser la part conservée', async () => {
      const { trip, pax, booking } = await k.accepted({ price: 2000 });
      await s.bookings.cancel(pax.id, booking.id, new Date(trip.departureAt.getTime() - 3_600_000));
      const payment = await k.payment(booking.id);
      const before = s.provider.executed.payout;
      expect(await s.settlement.processPayouts(k.hours(new Date(), 30), 25, only(payment.id))).toMatchObject({ paid: 1 });
      expect(await s.settlement.processPayouts(k.hours(new Date(), 30), 25, only(payment.id))).toMatchObject({ paid: 0 });
      expect(s.provider.executed.payout - before).toBe(1);
      const payout = await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } });
      expect(payout.amountXof).toBeLessThanOrEqual(payment.passengerPaysXof - payment.refundedXof);
    });

    it('une demande pas encore acceptée est remboursée intégralement, même tardivement', async () => {
      const { trip, pax, booking } = await k.paid({ price: 2000 });
      const result = await s.bookings.cancel(pax.id, booking.id, new Date(trip.departureAt.getTime() - 3_600_000));
      expect(result).toMatchObject({ refund: { refundXof: 2000, penaltyXof: 0 } });
    });

    it('la politique modifiée par la finance s’applique aux annulations suivantes', async () => {
      await s.settings.set('cancellation', { tiers: [{ minHours: 0, penaltyPct: 100 }] });
      try {
        const { trip, pax, booking } = await k.accepted({ price: 1000 });
        const result = await s.bookings.cancel(pax.id, booking.id, new Date(trip.departureAt.getTime() - 40 * 3_600_000));
        expect(result).toMatchObject({ cancelled: true, refund: { refundXof: 0, penaltyXof: 1000 } });
        const payment = await k.payment(booking.id);
        expect(payment).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedXof: 0 });
        expect(await s.prisma.refund.count({ where: { paymentId: payment.id } })).toBe(0);
        expect(await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ amountXof: 900 });
      } finally {
        await s.settings.set('cancellation', { tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] });
      }
    });

    it('annulation simultanée par le passager et le conducteur : une seule est appliquée, un seul remboursement', async () => {
      const { driver, pax, booking } = await k.accepted({ price: 2000 });
      const results = await Promise.allSettled([s.bookings.cancel(pax.id, booking.id), s.bookings.cancel(driver.id, booking.id)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const payment = await k.payment(booking.id);
      const refunds = await s.prisma.refund.findMany({ where: { paymentId: payment.id } });
      expect(refunds).toHaveLength(1);
      expect(payment.refundedXof).toBe(refunds[0].amountXof);
      expect(await s.prisma.bookingEvent.count({ where: { bookingId: booking.id, type: { startsWith: 'CANCELLED_BY' } } })).toBe(1);
    });

    it('20 annulations simultanées du même passager ne créent qu’un remboursement', async () => {
      const { pax, booking } = await k.accepted({ price: 2000 });
      const results = await Promise.allSettled(Array.from({ length: 20 }, () => s.bookings.cancel(pax.id, booking.id)));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(await s.prisma.refund.count({ where: { payment: { bookingId: booking.id } } })).toBe(1);
    });
  });

  describe('remboursement manuel et litige (finance)', () => {
    it('rembourse en partie : la part conservée revient au conducteur, commission déduite', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, booking } = await k.accepted({ price: 2000 });
      const payment = await k.payment(booking.id);
      const queued = await s.payments.refundManually(finance.id, payment.id, { amountXof: 500, reason: 'Geste commercial' });
      expect(queued).toMatchObject({ refundXof: 500, penaltyXof: 1500, driverXof: 1350 });
      expect(await k.payment(booking.id)).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedXof: 500 });
      expect(await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ driverId: driver.id, amountXof: 1350 });
      expect(await s.prisma.auditLog.count({ where: { actorId: finance.id, action: 'FINANCE_REFUND_MANUAL', targetId: payment.id } })).toBe(1);
      await expect(s.payments.refundManually(finance.id, payment.id, { reason: 'Encore' })).rejects.toBeInstanceOf(ConflictException);
    });

    it('rembourse tout le solde par défaut et refuse de dépasser le payé', async () => {
      const finance = await fx.admin('FINANCE');
      const { booking } = await k.paid({ price: 2000 });
      const payment = await k.payment(booking.id);
      await expect(s.payments.refundManually(finance.id, payment.id, { amountXof: 2001, reason: 'Trop' })).rejects.toBeInstanceOf(BadRequestException);
      expect(await s.payments.refundManually(finance.id, payment.id, { reason: 'Erreur de prélèvement' })).toMatchObject({ refundXof: 2000, penaltyXof: 0 });
      expect((await k.payment(booking.id)).status).toBe('REFUNDED');
      await expect(s.payments.refundManually(finance.id, 'inconnu-0000-0000-0000-000000000000', { reason: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('refuse de rembourser manuellement des fonds déjà libérés', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, trip, booking } = await k.accepted();
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      await expect(s.payments.refundManually(finance.id, (await k.payment(booking.id)).id, { reason: 'Tard' })).rejects.toThrow('séquestre');
    });
  });

  describe('grand livre en écriture seule', () => {
    it('refuse toute modification et toute suppression d’une écriture', async () => {
      const { booking } = await k.paid();
      const payment = await k.payment(booking.id);
      const entry = await s.prisma.ledgerEntry.findFirstOrThrow({ where: { paymentId: payment.id } });
      await expect(s.prisma.ledgerEntry.update({ where: { id: entry.id }, data: { amountXof: 1 } })).rejects.toThrow(/écriture seule/);
      await expect(s.prisma.ledgerEntry.delete({ where: { id: entry.id } })).rejects.toThrow(/écriture seule/);
      await expect(s.prisma.$executeRaw`UPDATE "LedgerEntry" SET "amountXof" = 1 WHERE id = ${entry.id}`).rejects.toThrow();
      await expect(s.prisma.$executeRaw`DELETE FROM "LedgerEntry" WHERE "paymentId" = ${payment.id}`).rejects.toThrow();
      expect(await s.prisma.ledgerEntry.findUniqueOrThrow({ where: { id: entry.id } })).toMatchObject({ amountXof: 2000 });
    });

    it('le journal d’audit est lui aussi en écriture seule', async () => {
      const finance = await fx.admin('FINANCE');
      const log = await s.audit.record(finance.id, 'FINANCE_TEST');
      await expect(s.prisma.auditLog.update({ where: { id: log.id }, data: { action: 'X' } })).rejects.toThrow(/écriture seule/);
      await expect(s.prisma.auditLog.delete({ where: { id: log.id } })).rejects.toThrow(/écriture seule/);
    });

    it('la purge de conservation ne touche jamais paiements, remboursements, reversements, grand livre ni audit', async () => {
      const { RetentionService } = await import('../src/privacy/retention.service');
      const touched: string[] = [];
      const guarded = new Proxy(s.prisma, {
        get(target, prop, receiver) {
          if (['payment', 'refund', 'payout', 'ledgerEntry', 'auditLog', 'idempotencyRecord'].includes(String(prop))) {
            const model = Reflect.get(target, prop, receiver);
            return new Proxy(model, { get: (m, op) => (['deleteMany', 'delete'].includes(String(op)) ? () => void touched.push(`${String(prop)}.${String(op)}`) : Reflect.get(m, op)) });
          }
          return Reflect.get(target, prop, receiver);
        },
      });
      await new RetentionService(guarded as never, { delete: async () => undefined } as never, { get: () => true } as never).run(new Date(Date.now() + 10 * 365 * 86_400_000));
      expect(touched).toEqual([]);
    });
  });

  describe('historique, reçus et synthèse', () => {
    it('liste paiements, remboursements et reversements avec filtres, pagination bornée et détail prix/commission/net', async () => {
      const { driver, trip, pax, booking } = await k.accepted({ price: 2000 });
      const late = await k.book(trip.id, 1, pax).catch(() => null); // le passager ne peut pas réserver deux fois
      expect(late).toBeNull();
      await s.bookings.cancel(pax.id, booking.id, new Date(trip.departureAt.getTime() - 3_600_000));
      const payment = await k.payment(booking.id);
      await s.settlement.processRefunds(new Date(), 25, only(payment.id));

      const all = await s.transactions.history(pax.id, {});
      expect(all.items.map((i) => i.type).sort()).toEqual(['PAYMENT', 'REFUND']);
      const pay = all.items.find((i) => i.type === 'PAYMENT')!;
      expect(pay).toMatchObject({ amountXof: 2000, priceXof: 2000, commissionXof: 200, driverNetXof: 1800, status: 'PARTIALLY_REFUNDED' });
      expect(all.items.find((i) => i.type === 'REFUND')).toMatchObject({ amountXof: 1000, status: 'DONE' });

      expect((await s.transactions.history(pax.id, { type: 'REFUND' })).items).toHaveLength(1);
      expect((await s.transactions.history(pax.id, { status: 'DONE' })).items.map((i) => i.type)).toEqual(['REFUND']);
      expect((await s.transactions.history(pax.id, { status: 'PAID' })).items).toHaveLength(0);
      expect((await s.transactions.history(pax.id, { from: new Date(Date.now() + 86_400_000) })).items).toHaveLength(0);
      expect((await s.transactions.history(pax.id, { take: 1 })).items).toHaveLength(1);
      expect((await s.transactions.history(pax.id, { take: 5000 })).take).toBe(100);
      expect((await s.transactions.history(pax.id, { take: 1, skip: 1 })).items).toHaveLength(1);

      await s.settlement.processPayouts(k.hours(new Date(), 30), 25, only(payment.id));
      const driverHistory = await s.transactions.history(driver.id, {});
      expect(driverHistory.items).toMatchObject([{ type: 'PAYOUT', status: 'PAID', amountXof: 900 }]);
      expect(await s.transactions.history((await fx.user()).id, {})).toMatchObject({ items: [], total: 0 });
    });

    it('exporte en CSV en neutralisant les formules, et refuse un autre format', async () => {
      const { trip, pax } = await k.paid({ price: 1000 });
      await s.prisma.trip.update({ where: { id: trip.id }, data: { originLabel: '=HYPERLINK("http://x")' } });
      const csv = await s.transactions.exportCsv(pax.id, {});
      expect(csv.startsWith('﻿date,type,statut,montant_fcfa')).toBe(true);
      expect(csv).toContain("\"'=HYPERLINK(");
      expect(csv).not.toMatch(/,=HYPERLINK/);
      await expect(s.transactions.exportCsv(pax.id, { format: 'pdf' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('délivre un reçu au payeur, au conducteur et à la finance, pas aux autres ni pour un paiement échoué', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, pax, booking } = await k.paid({ price: 2000 });
      const payment = await k.payment(booking.id);
      const receipt = await s.transactions.receipt(pax.id, payment.id);
      expect(receipt).toMatchObject({ amounts: { passengerPaysXof: 2000, commissionXof: 200, driverNetXof: 1800 }, status: 'HELD', payerPhoneMasked: payment.payerPhoneMasked });
      expect(receipt.receiptNumber).toMatch(/^REC-\d{6}-[0-9A-F]{8}$/);
      expect((await s.transactions.receipt(driver.id, payment.id)).payerPhoneMasked).toBeNull();
      await s.transactions.receipt(finance.id, payment.id);
      await expect(s.transactions.receipt((await fx.user()).id, payment.id)).rejects.toBeInstanceOf(NotFoundException);

      const { trip } = await k.trip();
      const other = await k.book(trip.id);
      const failed = await k.pay(other.pax, other.booking.id, BAD_PHONE);
      await expect(s.transactions.receipt(other.pax.id, failed.paymentId)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('contrôle l’accès au détail d’un paiement et masque les données du payeur au conducteur', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, pax, booking } = await k.paid();
      const id = (await k.payment(booking.id)).id;
      const asPayer = (await s.payments.get(pax.id, id)) as Record<string, unknown>;
      const asDriver = (await s.payments.get(driver.id, id)) as Record<string, unknown>;
      expect(asPayer.payerPhoneMasked).toBeDefined();
      expect(asDriver.payerPhoneMasked).toBeUndefined();
      expect(asDriver.providerRef).toBeUndefined();
      expect(JSON.stringify([asPayer, asDriver])).not.toContain('idempotencyKey');
      await s.payments.get(finance.id, id);
      await expect(s.payments.get((await fx.user()).id, id)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('affiche au conducteur ses reversements à venir, gelés et perçus', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, trip, booking } = await k.accepted({ price: 2000 });
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      expect(await s.transactions.payouts(driver.id, {})).toMatchObject({ upcomingXof: 1800, frozenXof: 0, paidXof: 0, items: [{ amountXof: 1800, priceXof: 2000, commissionXof: 200 }] });
      await s.payments.freezePayout(finance.id, (await k.payment(booking.id)).id, 'Contestation');
      expect(await s.transactions.payouts(driver.id, {})).toMatchObject({ upcomingXof: 0, frozenXof: 1800 });
    });

    it('offre à la finance le grand livre filtré et la synthèse (paiements, commissions, reversements, prix moyens)', async () => {
      const finance = await fx.admin('FINANCE');
      const { driver, trip, booking } = await k.accepted({ price: 3000 });
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      const payment = await k.payment(booking.id);
      await s.settlement.processPayouts(k.hours(new Date(), 30), 25, only(payment.id));
      await s.payments.refundManually(finance.id, (await k.paid({ price: 1000 })).outcome.paymentId, { reason: 'Test' });

      const trail = await s.transactions.auditTrail(finance.id, { paymentId: payment.id });
      expect(trail.ledger.map((l) => l.type).sort()).toEqual(['COMMISSION', 'PAYMENT', 'PAYOUT']);
      expect(trail.ledger.find((l) => l.type === 'PAYMENT')!.amountXof).toBe(3000);
      expect((await s.transactions.auditTrail(finance.id, { type: 'REFUND', userId: undefined })).ledger.every((l) => l.type === 'REFUND')).toBe(true);
      expect(await s.prisma.auditLog.count({ where: { actorId: finance.id, action: 'FINANCE_AUDIT_VIEWED' } })).toBe(2);
      expect((await s.transactions.auditTrail(finance.id, { take: 1 })).auditLogs.length).toBeLessThanOrEqual(1);

      const summary = await s.transactions.financeSummary({});
      expect(summary.collectedXof).toBeGreaterThanOrEqual(3000);
      expect(summary.commissionsXof).toBeGreaterThanOrEqual(300);
      expect(summary.paidOutXof).toBeGreaterThanOrEqual(2700);
      expect(summary.prices.averageTripPriceXof).toBeGreaterThan(0);
      expect(summary.payments.some((p) => p.status === 'RELEASED')).toBe(true);
      await expect(s.transactions.financeSummary({ from: new Date(), to: new Date(Date.now() - 86_400_000) })).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
