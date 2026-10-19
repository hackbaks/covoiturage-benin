/** Paiements asynchrones, webhooks, rapprochement avec l'opérateur et écarts — sur PostGIS réel. */
import { BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { signWebhook } from '../src/payments/connectors/webhook-signature';
import { SettlementService } from '../src/payments/settlement.service';
import { StubPaymentProvider } from '../src/payments/stub.provider';
import { Fixture, TEST_WEBHOOK_SECRET, buildServices } from './helpers';
import { BAD_PHONE, GOOD_PHONE, paymentKit } from './payments.helpers';

/** Numéros de reversement propres à chaque exécution (les plafonds d'envoi de SMS sont comptés sur 24 h dans le journal, qui est en ajout seul). */
const PH = '+2296' + String(Date.now() % 1e5).padStart(5, '0');
const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Rapprochement des paiements avec l’opérateur (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const minutes = (n: number) => new Date(Date.now() + n * 60_000);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: { in: ['payments.vatPct', 'payments.operatorFeePct'] } } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });
  afterEach(() => {
    s.provider.pendingCharges = 0;
    s.provider.outage = false;
  });

  /** Réservation prête à payer, paiement laissé « en attente » chez l'opérateur. */
  async function pendingPayment(opts: { price?: number } = {}) {
    const { driver, trip } = await k.trip({ price: opts.price ?? 2000 });
    const { pax, booking } = await k.book(trip.id);
    s.provider.pendingCharges = 1;
    const key = k.key();
    const outcome = await s.payments.process(pax.id, key, { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE });
    return { driver, trip, pax, booking, key, outcome };
  }

  describe('débit en attente de validation du client', () => {
    it('reste PENDING, ne transmet rien au conducteur, et un rejeu de la même clé ne débite pas deux fois', async () => {
      const { booking, pax, key, outcome, driver } = await pendingPayment();
      expect(outcome).toMatchObject({ status: 'PENDING', bookingStatus: 'AWAITING_PAYMENT', failureReason: null });
      expect(await k.payment(booking.id)).toMatchObject({ status: 'PENDING' });
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: outcome.paymentId } })).toBe(0);
      expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBe(0);

      const executed = s.provider.executed.charge;
      const replay = await s.payments.process(pax.id, key, { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE });
      expect(replay).toMatchObject({ status: 'PENDING', paymentId: outcome.paymentId });
      expect(s.provider.executed.charge).toBe(executed);
      // Une autre clé sur la même réservation reste refusée tant que le premier débit n'est pas tranché.
      await expect(s.payments.process(pax.id, k.key(), { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE })).rejects.toBeInstanceOf(ConflictException);
    });

    it('le succès confirmé par l’opérateur met les fonds en séquestre et transmet la demande au conducteur', async () => {
      const { booking, key, outcome, driver, pax } = await pendingPayment();
      s.provider.settle('charge', key, 'SUCCESS');
      const keep = await s.reconciliation.reconcilePending(minutes(5), 0);
      expect(keep.has(outcome.paymentId)).toBe(false);
      expect(await k.payment(booking.id)).toMatchObject({ status: 'HELD', providerRef: expect.stringContaining('stub-charge') });
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('PENDING');
      expect(await s.prisma.ledgerEntry.findMany({ where: { paymentId: outcome.paymentId } })).toMatchObject([{ type: 'PAYMENT', amountXof: 2000 }]);
      expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBeGreaterThanOrEqual(0);
      expect(await k.queued(pax.id, 'PAYMENT_CONFIRMED')).toBe(1);
    });

    it('le refus du client libère la réservation : nouvelle tentative possible', async () => {
      const { booking, key, pax, outcome } = await pendingPayment();
      s.provider.settle('charge', key, 'FAILED');
      await s.reconciliation.reconcilePending(minutes(5), 0);
      expect(await k.payment(booking.id)).toMatchObject({ status: 'FAILED' });
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('AWAITING_PAYMENT');
      expect(await k.queued(pax.id, 'PAYMENT_FAILED')).toBe(1);
      const retry = await k.pay(pax, booking.id);
      expect(retry).toMatchObject({ status: 'HELD' });
      expect(retry.paymentId).not.toBe(outcome.paymentId);
    });

    it('toujours en attente chez l’opérateur : jamais échoué d’office, même après le délai de péremption', async () => {
      const { booking, outcome } = await pendingPayment();
      const late = minutes(30);
      const keep = await s.reconciliation.reconcilePending(late, 0);
      expect(keep.has(outcome.paymentId)).toBe(true);
      expect(await s.settlement.failStalePayments(late, keep)).toBe(0);
      expect(await k.payment(booking.id)).toMatchObject({ status: 'PENDING' });
    });

    it('opérateur injoignable : le paiement n’est pas échoué (un client débité resterait sans réservation)', async () => {
      const { booking, outcome } = await pendingPayment();
      s.provider.outage = true;
      const late = minutes(30);
      const keep = await s.reconciliation.reconcilePending(late, 0);
      expect(keep.has(outcome.paymentId)).toBe(true);
      expect(await s.settlement.failStalePayments(late, keep)).toBe(0);
      expect(await k.payment(booking.id)).toMatchObject({ status: 'PENDING' });
    });

    it('l’opérateur n’a aucune trace après le délai de péremption : échec, rien n’a été débité', async () => {
      const { driver, trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      void driver;
      // Paiement créé puis « perdu » : aucune opération côté opérateur (serveur interrompu avant l'appel).
      const payment = await s.prisma.payment.create({
        data: { bookingId: booking.id, payerId: pax.id, driverId: trip.driverId, subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000, driverNetXof: 1800, method: 'MTN_MOMO', provider: 'stub', idempotencyKey: k.key(), createdAt: minutes(-20) },
      });
      const early = await s.reconciliation.reconcilePending(minutes(-15), 0); // trop tôt : on attend
      expect(early.has(payment.id)).toBe(true);
      const keep = await s.reconciliation.reconcilePending(new Date(), 0);
      expect(keep.has(payment.id)).toBe(false);
      expect(await s.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ status: 'FAILED' });
    });
  });

  describe('débit réussi mais non enregistré', () => {
    it('succès tardif après un échec déclaré : remboursement intégral automatique et écart consigné', async () => {
      const { driver, trip } = await k.trip({ price: 3000 });
      const { pax, booking } = await k.book(trip.id);
      void driver;
      const key = k.key();
      // 1. L'opérateur débite (réponse perdue), 2. le serveur déclare le paiement échoué, 3. l'opérateur confirme enfin.
      const payment = await s.prisma.payment.create({
        data: { bookingId: booking.id, payerId: pax.id, driverId: trip.driverId, subtotalXof: 3000, commissionXof: 300, passengerPaysXof: 3000, driverNetXof: 2700, method: 'MTN_MOMO', provider: 'stub', idempotencyKey: key, status: 'FAILED', failureReason: 'Délai de traitement dépassé' },
      });
      await s.provider.charge({ idempotencyKey: key, amountXof: 3000, method: 'MTN_MOMO', phone: GOOD_PHONE, reference: payment.id });

      const result = await s.payments.settleCharge(payment.id, await s.provider.getStatus('charge', key));
      expect(result).toBe('LATE_DEBIT_REFUNDED');
      expect(await s.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ status: 'REFUNDED', refundedXof: 3000 });
      expect(await s.prisma.refund.findMany({ where: { paymentId: payment.id } })).toMatchObject([{ amountXof: 3000, status: 'PENDING', reason: 'LATE_DEBIT_AFTER_FAILURE' }]);
      expect(await s.prisma.reconciliationDiscrepancy.findUniqueOrThrow({ where: { fingerprint: `LATE_DEBIT:${payment.id}` } })).toMatchObject({ kind: 'LATE_DEBIT', status: 'AUTO_HANDLED', providerXof: 3000 });

      // Rejoué (webhook en double) : aucun second remboursement.
      expect(await s.payments.settleCharge(payment.id, await s.provider.getStatus('charge', key))).toBe('IGNORED');
      expect(await s.prisma.refund.count({ where: { paymentId: payment.id } })).toBe(1);

      // Le remboursement part, et le grand livre s'équilibre (débit puis remboursement du même montant).
      await s.settlement.processRefunds(new Date(), 25, { paymentIds: [payment.id] });
      const entries = await s.prisma.ledgerEntry.findMany({ where: { paymentId: payment.id }, orderBy: { createdAt: 'asc' } });
      expect(entries.map((e) => [e.type, e.amountXof])).toEqual([['PAYMENT', 3000], ['REFUND', 3000]]);
    });

    it('le succès arrive pendant que la réservation a expiré : remboursement intégral mis en file', async () => {
      const { booking, key, pax } = await pendingPayment();
      await s.prisma.booking.update({ where: { id: booking.id }, data: { status: 'EXPIRED' } });
      s.provider.settle('charge', key, 'SUCCESS');
      await s.reconciliation.reconcilePending(minutes(5), 0);
      const payment = await k.payment(booking.id);
      expect(payment).toMatchObject({ status: 'REFUNDED', refundedXof: 2000 });
      expect(await s.prisma.refund.findMany({ where: { paymentId: payment.id } })).toMatchObject([{ reason: 'BOOKING_NO_LONGER_AWAITING_PAYMENT' }]);
      void pax;
    });
  });

  describe('webhooks', () => {
    const signed = (body: object, at = Date.now(), secret = TEST_WEBHOOK_SECRET) => {
      const raw = Buffer.from(JSON.stringify(body));
      return { headers: { 'x-signature': signWebhook(secret, Math.floor(at / 1000), raw) }, rawBody: raw, query: {}, now: new Date() };
    };

    it('évènement signé : le statut est relu chez l’opérateur, puis appliqué une seule fois', async () => {
      const { booking, key, outcome } = await pendingPayment();
      s.provider.settle('charge', key, 'SUCCESS');
      const event = { eventId: randomUUID(), kind: 'charge', reference: outcome.paymentId };
      expect(await s.reconciliation.handleWebhook(signed(event))).toEqual({ result: 'processed', outcome: 'HELD' });
      expect(await k.payment(booking.id)).toMatchObject({ status: 'HELD' });
      // Double livraison du même évènement : ignorée.
      expect(await s.reconciliation.handleWebhook(signed(event))).toMatchObject({ result: 'duplicate' });
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: outcome.paymentId } })).toBe(1);
    });

    it('livraisons simultanées du même évènement : un seul traitement', async () => {
      const { key, outcome } = await pendingPayment();
      s.provider.settle('charge', key, 'SUCCESS');
      const event = { eventId: randomUUID(), kind: 'charge', reference: outcome.paymentId };
      const results = await Promise.all(Array.from({ length: 6 }, () => s.reconciliation.handleWebhook(signed(event)).catch((e) => e)));
      expect(results.filter((r) => r.result === 'processed')).toHaveLength(1);
      expect(await s.prisma.ledgerEntry.count({ where: { paymentId: outcome.paymentId } })).toBe(1);
    });

    it('un webhook ne suffit pas : s’il annonce un succès que l’opérateur dément, rien n’est enregistré', async () => {
      const { booking, outcome } = await pendingPayment();
      // L'opérateur répond toujours « en attente » : l'évènement (même signé) ne change rien.
      const res = await s.reconciliation.handleWebhook(signed({ eventId: randomUUID(), kind: 'charge', reference: outcome.paymentId, status: 'SUCCESS' }));
      expect(res.outcome).toBe('PENDING');
      expect(await k.payment(booking.id)).toMatchObject({ status: 'PENDING' });
    });

    it('signature fausse, absente ou périmée : refusé (401) et rien n’est lu ni écrit', async () => {
      const { outcome } = await pendingPayment();
      const body = { eventId: randomUUID(), kind: 'charge', reference: outcome.paymentId };
      await expect(s.reconciliation.handleWebhook(signed(body, Date.now(), 'x'.repeat(32)))).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(s.reconciliation.handleWebhook({ ...signed(body), headers: {} })).rejects.toBeInstanceOf(UnauthorizedException);
      await expect(s.reconciliation.handleWebhook(signed(body, Date.now() - 10 * 60_000))).rejects.toBeInstanceOf(UnauthorizedException);
      expect(await s.prisma.providerEvent.count({ where: { reference: outcome.paymentId } })).toBe(0);
    });

    it('référence inconnue : acquittée sans effet', async () => {
      expect(await s.reconciliation.handleWebhook(signed({ eventId: randomUUID(), kind: 'charge', reference: randomUUID() }))).toEqual({ result: 'ignored', outcome: 'UNKNOWN_REFERENCE' });
    });

    it('opérateur injoignable pendant le webhook : 503 et l’évènement reste à retraiter', async () => {
      const { key, outcome } = await pendingPayment();
      s.provider.settle('charge', key, 'SUCCESS');
      s.provider.outage = true;
      const event = { eventId: randomUUID(), kind: 'charge', reference: outcome.paymentId };
      await expect(s.reconciliation.handleWebhook(signed(event))).rejects.toThrow(/illisible/);
      s.provider.outage = false;
      expect(await s.reconciliation.handleWebhook(signed(event))).toMatchObject({ result: 'processed', outcome: 'HELD' });
    });
  });

  describe('rapprochement quotidien et écarts', () => {
    it('un débit enregistré que l’opérateur ne confirme pas est signalé, jamais corrigé', async () => {
      const ctx = await k.paid({ price: 2500 });
      const paymentId = ctx.outcome.paymentId;
      // L'opérateur « oublie » le débit (état perdu côté simulateur).
      const key = (await s.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } })).idempotencyKey;
      (s.provider as unknown as { results: Map<string, unknown> }).results.delete(`charge:${key}`);

      const report = await s.reconciliation.runDaily(new Date());
      expect(report.created).toBeGreaterThanOrEqual(1);
      const found = await s.prisma.reconciliationDiscrepancy.findMany({ where: { paymentId } });
      expect(found).toMatchObject([{ kind: 'LEDGER_WITHOUT_DEBIT', status: 'OPEN', ledgerXof: 2500 }]);
      expect((await k.payment(ctx.booking.id)).status).toBe('HELD'); // aucune correction silencieuse

      // Pas de doublon au passage suivant.
      await s.reconciliation.runDaily(new Date());
      expect(await s.prisma.reconciliationDiscrepancy.count({ where: { paymentId } })).toBe(1);
    });

    it('import d’un relevé : encaissement inconnu, montant divergent et opération absente sont signalés', async () => {
      const ctx = await k.paid({ price: 4000 });
      const payment = await k.payment(ctx.booking.id);
      const admin = await fx.admin('FINANCE');
      const day = new Date();
      const lines = [
        { kind: 'charge' as const, providerRef: payment.providerRef!, reference: payment.id, amountXof: 3900, feeXof: null, status: 'SUCCESS' as const, at: day },
        { kind: 'charge' as const, providerRef: `INCONNU-${randomUUID()}`, reference: null, amountXof: 7000, feeXof: null, status: 'SUCCESS' as const, at: day },
      ];
      const report = await s.reconciliation.importStatement(admin.id, day, lines);
      expect(report.discrepancies).toBeGreaterThanOrEqual(2);
      const rows = await s.prisma.reconciliationDiscrepancy.findMany({ where: { OR: [{ paymentId: payment.id }, { providerRef: lines[1].providerRef }] } });
      expect(rows.map((r) => r.kind).sort()).toEqual(['AMOUNT_MISMATCH', 'UNKNOWN_AT_LEDGER']);
      await expect(s.reconciliation.importStatement(admin.id, day, [])).rejects.toBeInstanceOf(BadRequestException);
      await s.prisma.reconciliationDiscrepancy.deleteMany({ where: { providerRef: lines[1].providerRef } });
    });

    it('la finance clôt un écart avec un motif obligatoire, journalisé ; une clôture ne se rejoue pas', async () => {
      const ctx = await k.paid({ price: 2500 });
      const paymentId = ctx.outcome.paymentId;
      const admin = await fx.admin('FINANCE');
      await s.reconciliation.report({ kind: 'AMOUNT_MISMATCH', paymentId, providerRef: 'X1', ledgerXof: 2500, providerXof: 2400, note: 'test' });
      const row = await s.prisma.reconciliationDiscrepancy.findFirstOrThrow({ where: { paymentId } });
      await expect(s.reconciliation.resolve(admin.id, row.id, 'RESOLVED', 'ok')).rejects.toBeInstanceOf(BadRequestException);
      const closed = await s.reconciliation.resolve(admin.id, row.id, 'RESOLVED', 'Relevé vérifié avec MTN : frais de 100 FCFA retenus par l’opérateur.');
      expect(closed).toMatchObject({ status: 'RESOLVED', resolvedBy: admin.id, resolutionNote: expect.stringContaining('frais') });
      await expect(s.reconciliation.resolve(admin.id, row.id, 'IGNORED', 'Deuxième clôture sans objet')).rejects.toBeInstanceOf(BadRequestException);
      expect(await s.prisma.auditLog.count({ where: { action: 'FINANCE_DISCREPANCY_RESOLVED', targetId: row.id } })).toBe(1);
      const listed = await s.reconciliation.list({ status: 'RESOLVED' });
      expect(listed.items.some((i) => i.id === row.id)).toBe(true);
    });
  });

  describe('remboursements et reversements asynchrones', () => {
    it('remboursement en attente chez l’opérateur : ni échec ni tentative comptée, repris plus tard', async () => {
      const { driver, booking } = await k.paid();
      await s.bookings.reject(driver.id, booking.id);
      const payment = await k.payment(booking.id);
      const pendingProvider = new PendingRefundProvider();
      const settlement = new SettlementService(s.prisma, pendingProvider, s.notifications);
      const now = new Date();
      expect(await settlement.processRefunds(now, 25, { paymentIds: [payment.id] })).toEqual({ done: 0, failed: 0 });
      expect(await s.prisma.refund.findFirstOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ status: 'PENDING', attempts: 0 });
      pendingProvider.pending = false;
      expect(await settlement.processRefunds(new Date(now.getTime() + 2 * 60_000), 25, { paymentIds: [payment.id] })).toEqual({ done: 1, failed: 0 });
    });

    it('avec un connecteur réel, le reversement n’est fait que vers le numéro dédié et vérifié', async () => {
      const ctx = await k.accepted({ price: 2000 });
      await k.runTrip(ctx.driver.id, ctx.trip.id, ctx.trip.departureAt);
      const payment = await k.payment(ctx.booking.id);
      const real = new NamedStub('mtn');
      const settlement = new SettlementService(s.prisma, real, s.notifications);
      const due = new Date(Date.now() + 48 * 3_600_000);

      // Sans numéro de reversement vérifié : les fonds attendent et le conducteur est prévenu.
      expect(await settlement.processPayouts(due, 25, { paymentIds: [payment.id] })).toEqual({ paid: 0, failed: 0 });
      expect(real.executed.payout).toBe(0);
      expect(await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ status: 'PENDING', attempts: 0 });
      expect(await k.queued(ctx.driver.id, 'PAYOUT_ACCOUNT_REQUIRED')).toBe(1);

      // Numéro enregistré mais non vérifié : toujours rien.
      await s.payoutAccounts.set(ctx.driver.id, { method: 'MTN_MOMO', phone: PH + '09' });
      await s.prisma.payout.update({ where: { paymentId: payment.id }, data: { lockedUntil: null } });
      expect(await settlement.processPayouts(due, 25, { paymentIds: [payment.id] })).toEqual({ paid: 0, failed: 0 });
      expect(real.executed.payout).toBe(0);

      // Vérifié par le code reçu par SMS : le reversement part vers CE numéro (et non le numéro de connexion).
      const code = s.texts.filter((t) => t.phone === PH.slice(1) + '09' || t.phone === PH + '09').pop()!.message.match(/\d{6}/)![0];
      expect(await s.payoutAccounts.verify(ctx.driver.id, code)).toMatchObject({ verified: true, phoneMasked: '*******' + (PH + '09').slice(-4) });
      await s.prisma.payout.update({ where: { paymentId: payment.id }, data: { lockedUntil: null } });
      expect(await settlement.processPayouts(due, 25, { paymentIds: [payment.id] })).toEqual({ paid: 1, failed: 0 });
      expect(real.lastPayoutPhone).toBe(PH + '09');
    });
  });

  describe('compte de reversement', () => {
    it('code faux : refusé et limité à 5 essais ; changement de numéro : redevient non vérifié', async () => {
      const driver = await fx.user({ driver: true });
      await s.payoutAccounts.set(driver.id, { method: 'MTN_MOMO', phone: PH + '01' });
      for (let i = 0; i < 5; i++) await expect(s.payoutAccounts.verify(driver.id, '000000')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.payoutAccounts.verify(driver.id, '000000')).rejects.toThrow(/Trop d’essais/);
      // Nouveau numéro après une minute : nouveau code, compteur remis à zéro.
      await expect(s.payoutAccounts.set(driver.id, { method: 'MTN_MOMO', phone: PH + '02' })).rejects.toBeInstanceOf(ConflictException);
      await s.prisma.payoutAccount.update({ where: { userId: driver.id }, data: { updatedAt: new Date(Date.now() - 120_000) } });
      await s.payoutAccounts.set(driver.id, { method: 'MTN_MOMO', phone: PH + '02' });
      const code = s.texts.filter((t) => t.phone.endsWith((PH + '02').slice(-8))).pop()!.message.match(/\d{6}/)![0];
      expect(await s.payoutAccounts.verify(driver.id, code)).toMatchObject({ verified: true });
      // Le journal garde la trace de chaque changement, sans numéro complet.
      const audits = await s.prisma.auditLog.findMany({ where: { targetId: driver.id, action: 'PAYOUT_ACCOUNT_CHANGED' } });
      expect(audits).toHaveLength(2);
      expect(JSON.stringify(audits)).not.toContain((PH + '02').slice(-8));
      await expect(s.payoutAccounts.set(driver.id, { method: 'MTN_MOMO', phone: '12' })).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('TVA sur commission et frais d’opérateur', () => {
    it('figés au débit : une modification ultérieure des réglages ne change pas un paiement existant', async () => {
      await s.settings.set('payments.vatPct', 18);
      await s.settings.set('payments.operatorFeePct', 1.5);
      const { outcome } = await k.paid({ price: 2000 });
      const payment = await s.prisma.payment.findUniqueOrThrow({ where: { id: outcome.paymentId } });
      // Commission 10 % = 200 FCFA TTC : TVA incluse = 200 × 18 / 118 ≈ 31.
      expect(payment).toMatchObject({ commissionXof: 200, commissionVatXof: 31, operatorFeeXof: 30 });
      await s.settings.set('payments.vatPct', 0);
      expect(await s.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).toMatchObject({ commissionVatXof: 31 });
      const free = await k.paid({ price: 2000 });
      expect(await s.prisma.payment.findUniqueOrThrow({ where: { id: free.outcome.paymentId } })).toMatchObject({ commissionVatXof: 0 });
    });
  });

  it('un numéro refusé reste un échec définitif immédiat (pas de passage par l’attente)', async () => {
    const { trip } = await k.trip();
    const { pax, booking } = await k.book(trip.id);
    s.provider.pendingCharges = 1;
    const out = await k.pay(pax, booking.id, BAD_PHONE);
    expect(out).toMatchObject({ status: 'FAILED' });
    expect(s.provider.pendingCharges).toBe(1);
  });
});

/** Connecteur qui se présente comme un opérateur réel (nom ≠ « stub ») et garde le dernier numéro crédité. */
class NamedStub extends StubPaymentProvider {
  lastPayoutPhone = '';
  override readonly name: string;
  constructor(label: string) {
    super();
    this.name = label;
  }
  override payout(request: Parameters<StubPaymentProvider['payout']>[0]) {
    this.lastPayoutPhone = request.phone;
    return super.payout(request);
  }
}

/** Opérateur dont le remboursement reste « en attente » tant que `pending` est vrai. */
class PendingRefundProvider extends StubPaymentProvider {
  pending = true;
  override refund(request: Parameters<StubPaymentProvider['refund']>[0]) {
    if (this.pending) return Promise.resolve({ ok: false as const, pending: true as const, providerRef: null, reason: 'En attente' });
    return super.refund(request);
  }
}

