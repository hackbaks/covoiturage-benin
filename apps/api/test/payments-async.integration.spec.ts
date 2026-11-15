/** Paiement Mobile Money asynchrone (client qui confirme sur son téléphone) : état « en attente », webhook, rapprochement — sur PostGIS réel. */
import { PaymentProvider, ProviderPendingError, type ChargeRequest, type PayoutRequest, type RefundRequest } from '../src/payments/provider';
import { PaymentsService } from '../src/payments/payments.service';
import { STALE_PENDING_PAYMENT_MS } from '../src/payments/constants';
import { Fixture, buildServices } from './helpers';
import { GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

type Remote = 'pending' | 'ok' | 'failed' | 'absent';

/** Fournisseur asynchrone de test : le débit reste « en attente » jusqu'à ce que le test décide (le client confirme, refuse, ou rien). */
class AsyncProvider extends PaymentProvider {
  readonly name = 'async-test';
  remote = new Map<string, Remote>();
  refs = new Map<string, string>();
  charges = 0;
  mode: 'pending' | 'ok' = 'pending';
  breakReconcile = false;

  async charge(request: ChargeRequest) {
    this.charges++;
    const ref = this.refs.get(request.idempotencyKey) ?? `tx-${request.idempotencyKey}`;
    this.refs.set(request.idempotencyKey, ref);
    this.remote.set(request.idempotencyKey, this.mode);
    if (this.mode === 'ok') return { ok: true as const, providerRef: ref };
    throw new ProviderPendingError(ref);
  }
  async reconcileCharge(key: string, providerRef: string | null) {
    if (this.breakReconcile) throw new Error('FedaPay indisponible');
    const status = this.remote.get(key) ?? 'absent';
    return { status, providerRef: providerRef ?? this.refs.get(key) };
  }
  async refund(_r: RefundRequest) { return { ok: true as const, providerRef: 'refund-x' }; }
  async payout(_r: PayoutRequest) { return { ok: true as const, providerRef: 'payout-x' }; }
}

run('Paiement asynchrone (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const provider = new AsyncProvider();
  const payments = new PaymentsService(s.prisma, provider, s.settings, s.notifications, s.bookings, s.audit);
  const pay = (pax: { id: string }, bookingId: string, key = k.key()) => payments.process(pax.id, key, { bookingId, method: 'MTN_MOMO', phone: GOOD_PHONE });

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => { await fx.cleanup(); await s.prisma.$disconnect(); });
  beforeEach(() => { provider.mode = 'pending'; provider.breakReconcile = false; });

  async function pending(key = k.key()) {
    const { driver, trip } = await k.trip();
    const { pax, booking } = await k.book(trip.id);
    const outcome = await pay(pax, booking.id, key);
    return { driver, trip, pax, booking, outcome, key };
  }

  it('client qui n’a pas encore confirmé : « en attente », ni échec ni séquestre, conducteur non prévenu', async () => {
    const { driver, booking, outcome } = await pending();
    expect(outcome).toMatchObject({ status: 'PENDING', bookingStatus: 'AWAITING_PAYMENT', failureReason: null });
    const payment = await k.payment(booking.id);
    expect(payment).toMatchObject({ status: 'PENDING' });
    expect(payment.providerRef).toMatch(/^tx-/);
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('AWAITING_PAYMENT');
    expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBe(0);
    expect(await s.prisma.ledgerEntry.count({ where: { paymentId: payment.id } })).toBe(0);
  });

  it('rejouer la même clé pendant l’attente répond tout de suite « en attente », sans nouveau débit', async () => {
    const { pax, booking, key } = await pending();
    const before = provider.charges;
    const started = Date.now();
    const replay = await pay(pax, booking.id, key);
    expect(replay.status).toBe('PENDING');
    expect(Date.now() - started).toBeLessThan(2000);
    expect(provider.charges).toBe(before);
  });

  it('une autre clé sur une réservation dont le paiement est en attente est refusée (pas de double débit)', async () => {
    const { pax, booking } = await pending();
    await expect(pay(pax, booking.id)).rejects.toThrow(/déjà en cours|déjà payée/);
  });

  it('le client confirme : le rapprochement place les fonds en séquestre, transmet la demande et notifie', async () => {
    const { driver, pax, booking, key } = await pending();
    provider.remote.set(key, 'ok');
    expect((await payments.reconcilePending()).held).toBeGreaterThanOrEqual(1);
    const payment = await k.payment(booking.id);
    expect(payment.status).toBe('HELD');
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('PENDING');
    expect(await s.prisma.ledgerEntry.count({ where: { paymentId: payment.id, type: 'PAYMENT' } })).toBe(1);
    expect(await k.queued(pax.id, 'PAYMENT_CONFIRMED')).toBe(1);
    expect(await k.queued(driver.id, 'BOOKING_REQUESTED')).toBe(1);
    // L'ancienne requête rejouée reçoit désormais le résultat final.
    expect((await pay(pax, booking.id, key)).status).toBe('HELD');
  });

  it('le client refuse ou annule : échec, nouvel essai possible avec une nouvelle clé', async () => {
    const { pax, booking, key } = await pending();
    provider.remote.set(key, 'failed');
    expect((await payments.reconcilePending()).failed).toBeGreaterThanOrEqual(1);
    expect((await k.payment(booking.id)).status).toBe('FAILED');
    expect((await pay(pax, booking.id, key)).status).toBe('FAILED'); // la clé rejouée rend le résultat figé
    provider.mode = 'ok';
    expect((await pay(pax, booking.id)).status).toBe('HELD'); // nouvelle clé
  });

  it('sans décision : le paiement reste en attente, même bien plus tard (jamais un échec par simple écoulement du temps)', async () => {
    const { booking } = await pending();
    const payment = await k.payment(booking.id);
    await s.prisma.payment.update({ where: { id: payment.id }, data: { createdAt: new Date(Date.now() - 6 * 3_600_000) } });
    await payments.reconcilePending();
    expect((await k.payment(booking.id)).status).toBe('PENDING');
  });

  it('webhook : règle le paiement dont la référence est donnée ; référence inconnue ou déjà réglée : rien', async () => {
    const { booking, key } = await pending();
    const ref = (await k.payment(booking.id)).providerRef!;
    expect(await payments.reconcileByProviderRef('tx-inconnue')).toBe('unknown');
    provider.remote.set(key, 'ok');
    expect(await payments.reconcileByProviderRef(ref)).toBe('held');
    expect(await payments.reconcileByProviderRef(ref)).toBe('unknown'); // déjà réglé : l'événement rejoué est sans effet
    expect((await k.payment(booking.id)).status).toBe('HELD');
  });

  it('webhooks et rapprochements simultanés : un seul séquestre, une seule écriture comptable, une seule notification', async () => {
    const { pax, booking, key } = await pending();
    const ref = (await k.payment(booking.id)).providerRef!;
    provider.remote.set(key, 'ok');
    await Promise.all([
      ...Array.from({ length: 10 }, () => payments.reconcileByProviderRef(ref)),
      ...Array.from({ length: 5 }, () => payments.reconcilePending()),
    ]);
    const payment = await k.payment(booking.id);
    expect(payment.status).toBe('HELD');
    expect(await s.prisma.ledgerEntry.count({ where: { paymentId: payment.id, type: 'PAYMENT' } })).toBe(1);
    expect(await k.queued(pax.id, 'PAYMENT_CONFIRMED')).toBe(1);
  });

  it('confirmation tardive après annulation de la réservation : fonds remboursés, pas de réservation fantôme', async () => {
    const { pax, booking, key } = await pending();
    await s.prisma.booking.update({ where: { id: booking.id }, data: { status: 'CANCELLED' } });
    provider.remote.set(key, 'ok');
    await payments.reconcilePending();
    const payment = await k.payment(booking.id);
    expect(payment.status).toBe('REFUNDED');
    expect(await s.prisma.refund.count({ where: { paymentId: payment.id, status: 'PENDING', amountXof: payment.passengerPaysXof } })).toBe(1);
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('CANCELLED');
    void pax;
  });

  it('le fournisseur injoignable pendant le rapprochement ne change rien et ne lève pas d’erreur', async () => {
    const { booking, key } = await pending();
    provider.remote.set(key, 'ok');
    provider.breakReconcile = true;
    await expect(payments.reconcilePending()).resolves.toBeDefined();
    expect((await k.payment(booking.id)).status).toBe('PENDING');
    provider.breakReconcile = false;
    await payments.reconcilePending();
    expect((await k.payment(booking.id)).status).toBe('HELD');
  });

  it('débit jamais reçu par le fournisseur : échec seulement une fois le délai passé', async () => {
    const { trip } = await k.trip();
    const { pax, booking } = await k.book(trip.id);
    const stuck = await s.prisma.payment.create({
      data: { bookingId: booking.id, payerId: pax.id, driverId: trip.driverId, subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000, driverNetXof: 1800, method: 'MTN_MOMO', provider: 'async-test', idempotencyKey: k.key() },
    });
    await payments.reconcilePending();
    expect((await s.prisma.payment.findUniqueOrThrow({ where: { id: stuck.id } })).status).toBe('PENDING'); // trop récent : peut encore être en cours d'appel
    await s.prisma.payment.update({ where: { id: stuck.id }, data: { createdAt: new Date(Date.now() - STALE_PENDING_PAYMENT_MS - 60_000) } });
    await payments.reconcilePending();
    expect((await s.prisma.payment.findUniqueOrThrow({ where: { id: stuck.id } })).status).toBe('FAILED');
  });

  it('paiement qui aboutit tout de suite : comportement inchangé', async () => {
    provider.mode = 'ok';
    const { outcome } = await pending();
    expect(outcome.status).toBe('HELD');
  });
});
