/**
 * Parcours complet avec le connecteur MTN contre le bac à sable (vrai HTTP dans les deux sens) :
 * paiement, attente de validation, rappel de l'opérateur reçu par l'API, remboursement et reversement.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { createServer } from 'net';
import request from 'supertest';

import { MtnSandbox } from '../src/payments/sandbox/mtn-sandbox';
import { callbackToken } from '../src/payments/connectors/webhook-signature';
import { uuidFromKey } from '../src/payments/connectors/operator-http';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const SECRET = 'm'.repeat(40);
const sandbox = new MtnSandbox({ currency: 'XOF' });

const freePort = () =>
  new Promise<number>((resolve) => {
    const srv = createServer().listen(0, () => {
      const { port } = srv.address() as { port: number };
      srv.close(() => resolve(port));
    });
  });

run('Parcours MTN contre le bac à sable (HTTP, PostGIS)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  let s: ReturnType<typeof import('./helpers').buildServices>;
  let fx: import('./helpers').Fixture;
  let k: ReturnType<typeof import('./payments.helpers').paymentKit>;
  const saved: Record<string, string | undefined> = {};
  const api = () => request(app.getHttpServer());
  const wait = async (check: () => Promise<boolean>, ms = 4000) => {
    for (const start = Date.now(); Date.now() - start < ms; ) {
      if (await check()) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('Condition non atteinte à temps');
  };

  beforeAll(async () => {
    const base = await sandbox.start();
    const port = await freePort();
    const env: Record<string, string> = {
      NODE_ENV: 'test', REDIS_URL: process.env.REDIS_URL ?? 'redis://localhost:6379', JWT_ACCESS_SECRET: 'a'.repeat(32), JWT_REFRESH_SECRET: 'b'.repeat(32), JOBS_ENABLED: 'false',
      PAYMENT_PROVIDER: 'mtn', PAYMENT_WEBHOOK_SECRET: SECRET, PAYMENT_CHARGE_WAIT_MS: '150', PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
      MTN_BASE_URL: base, MTN_TARGET_ENVIRONMENT: 'sandbox', MTN_CURRENCY: 'XOF',
      MTN_COLLECTION_SUBSCRIPTION_KEY: sandbox.credentials.collection.subscriptionKey, MTN_COLLECTION_API_USER: sandbox.credentials.collection.apiUser, MTN_COLLECTION_API_KEY: sandbox.credentials.collection.apiKey,
      MTN_DISBURSEMENT_SUBSCRIPTION_KEY: sandbox.credentials.disbursement.subscriptionKey, MTN_DISBURSEMENT_API_USER: sandbox.credentials.disbursement.apiUser, MTN_DISBURSEMENT_API_KEY: sandbox.credentials.disbursement.apiKey,
    };
    for (const [key, value] of Object.entries(env)) {
      saved[key] = process.env[key];
      process.env[key] = value;
    }
    const { AppModule } = await import('../src/app.module');
    const helpers = await import('./helpers');
    const kit = await import('./payments.helpers');
    s = helpers.buildServices();
    fx = new helpers.Fixture(s);
    k = kit.paymentKit(s, fx);
    await s.prisma.$connect();
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication({ rawBody: true });
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    await app.listen(port, '127.0.0.1');
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app?.close();
    await sandbox.stop();
    await fx?.cleanup();
    await s?.prisma.$disconnect();
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const auth = async (userId: string) => {
    const session = await s.prisma.authSession.create({ data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000), authenticatedAt: new Date() } });
    return `Bearer ${await jwt.signAsync({ sub: userId, sid: session.id })}`;
  };
  const pay = async (pax: { id: string }, bookingId: string, phone: string, key = k.key()) =>
    api().post('/api/v1/payments/process').set('Authorization', await auth(pax.id)).set('Idempotency-Key', key).send({ bookingId, method: 'MTN_MOMO', phone });

  it('le connecteur actif est MTN (le simulateur n’est pas utilisé)', async () => {
    const { PaymentProvider } = await import('../src/payments/provider');
    expect(app.get(PaymentProvider).name).toBe('mtn');
  });

  it('paiement accepté par MTN : fonds en séquestre, une seule demande de débit chez l’opérateur', async () => {
    const { trip } = await k.trip({ price: 2000 });
    const { pax, booking } = await k.book(trip.id);
    const res = await pay(pax, booking.id, '+22997000001');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'HELD', bookingStatus: 'PENDING', amounts: { passengerPaysXof: 2000 } });
    const payment = await k.payment(booking.id);
    expect(payment.providerRef).toMatch(/^\d{10}$/);
    expect(sandbox.all('requesttopay').filter((t) => t.externalId === payment.id)).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toContain('97000001');
  });

  it('échec MTN (solde insuffisant) : message lisible, réservation libre pour une nouvelle tentative', async () => {
    const { trip } = await k.trip();
    const { pax, booking } = await k.book(trip.id);
    const res = await pay(pax, booking.id, '+22997000000');
    expect(res.body).toMatchObject({ status: 'FAILED', failureReason: 'Solde insuffisant sur le compte Mobile Money', bookingStatus: 'AWAITING_PAYMENT' });
  });

  it('attente de validation puis rappel MTN reçu par l’API : fonds en séquestre, rappel rejoué sans effet', async () => {
    const { trip } = await k.trip({ price: 3000 });
    const { pax, booking } = await k.book(trip.id);
    const key = k.key();
    const res = await pay(pax, booking.id, '+22997000002', key);
    expect(res.body).toMatchObject({ status: 'PENDING', bookingStatus: 'AWAITING_PAYMENT' });
    expect(await k.payment(booking.id)).toMatchObject({ status: 'PENDING' });
    // Rejeu côté client : même réponse, aucun second débit chez l'opérateur.
    const replay = await pay(pax, booking.id, '+22997000002', key);
    expect(replay.body).toMatchObject({ status: 'PENDING', paymentId: res.body.paymentId });
    expect(sandbox.all('requesttopay').filter((t) => t.externalId === res.body.paymentId)).toHaveLength(1);

    // Le client valide sur son téléphone : MTN rappelle l'URL transmise (PUT, jeton dans l'URL).
    const before = sandbox.callbacks.length;
    await sandbox.approve(uuidFromKey(`charge:${key}`));
    await wait(async () => (await k.payment(booking.id)).status === 'HELD');
    expect(sandbox.callbacks.slice(before)).toMatchObject([{ status: 200 }]);
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('PENDING');
    expect(await s.prisma.ledgerEntry.count({ where: { paymentId: res.body.paymentId, type: 'PAYMENT' } })).toBe(1);

    // Double rappel : identique, accepté mais sans effet.
    const token = callbackToken(SECRET, 'mtn');
    const body = { externalId: res.body.paymentId, status: 'SUCCESSFUL', amount: '3000', currency: 'XOF' };
    const again = await request(app.getHttpServer()).put(`/api/v1/payments/webhooks/mtn?token=${token}&kind=charge`).send(body);
    const twice = await request(app.getHttpServer()).put(`/api/v1/payments/webhooks/mtn?token=${token}&kind=charge`).send(body);
    expect(again.status).toBe(200);
    expect(twice.body).toMatchObject({ received: true, result: 'duplicate' });
    expect(await s.prisma.ledgerEntry.count({ where: { paymentId: res.body.paymentId, type: 'PAYMENT' } })).toBe(1);
  });

  it('rappel sans jeton valide, ou pour un autre connecteur : refusé', async () => {
    const body = { externalId: 'x', status: 'SUCCESSFUL' };
    expect((await api().put('/api/v1/payments/webhooks/mtn?token=faux').send(body)).status).toBe(401);
    expect((await api().post('/api/v1/payments/webhooks/mtn').send(body)).status).toBe(401);
    expect((await api().post(`/api/v1/payments/webhooks/moov?token=${callbackToken(SECRET, 'mtn')}`).send(body)).status).toBe(404);
  });

  it('panne MTN pendant le paiement : la réservation reste payable plus tard, rien n’est débité deux fois', async () => {
    const { trip } = await k.trip();
    const { pax, booking } = await k.book(trip.id);
    sandbox.outage = true;
    const failed = await pay(pax, booking.id, '+22997000001');
    sandbox.outage = false;
    expect(failed.body).toMatchObject({ status: 'FAILED', failureReason: 'Le service de paiement ne répond pas' });
    expect(sandbox.all('requesttopay').filter((t) => t.externalId === failed.body.paymentId)).toHaveLength(0);
    const retry = await pay(pax, booking.id, '+22997000001');
    expect(retry.body).toMatchObject({ status: 'HELD' });
  });

  it('refus du conducteur : remboursement exécuté chez MTN sur le débit d’origine, une seule fois', async () => {
    const { SettlementService } = await import('../src/payments/settlement.service');
    const { trip, driver } = await k.trip({ price: 2000 });
    const { pax, booking } = await k.book(trip.id);
    await pay(pax, booking.id, '+22997000001');
    await s.bookings.reject(driver.id, booking.id);
    const payment = await k.payment(booking.id);
    const settlement = app.get(SettlementService);
    await Promise.all(Array.from({ length: 3 }, () => settlement.processRefunds(new Date(), 25, { paymentIds: [payment.id] })));
    const refunds = sandbox.all('refund').filter((t) => t.externalId === payment.id);
    expect(refunds).toHaveLength(1);
    expect(refunds[0]).toMatchObject({ amount: '2000', status: 'SUCCESSFUL', referenceIdToRefund: uuidFromKey(`charge:${payment.idempotencyKey}`) });
    expect(await s.prisma.refund.findFirstOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ status: 'DONE' });
  });

  it('reversement : uniquement vers le numéro dédié vérifié, via l’API Disbursement, une seule fois', async () => {
    const { SettlementService } = await import('../src/payments/settlement.service');
    const { trip, driver } = await k.trip({ price: 2000 });
    const { pax, booking } = await k.book(trip.id);
    await pay(pax, booking.id, '+22997000001');
    await s.bookings.accept(driver.id, booking.id);
    await k.runTrip(driver.id, trip.id, trip.departureAt);
    const payment = await k.payment(booking.id);
    const settlement = app.get(SettlementService);
    const due = new Date(Date.now() + 48 * 3_600_000);

    // Aucun numéro vérifié : les fonds attendent, rien n'est envoyé à MTN.
    await settlement.processPayouts(due, 25, { paymentIds: [payment.id] });
    expect(sandbox.all('transfer').filter((t) => t.externalId === payment.id)).toHaveLength(0);

    await s.prisma.payoutAccount.create({ data: { userId: driver.id, method: 'MTN_MOMO', phone: '+22961000007', verifiedAt: new Date() } });
    await s.prisma.payout.update({ where: { paymentId: payment.id }, data: { lockedUntil: null } });
    await Promise.all(Array.from({ length: 3 }, () => settlement.processPayouts(due, 25, { paymentIds: [payment.id] })));
    const transfers = sandbox.all('transfer').filter((t) => t.externalId === payment.id);
    expect(transfers).toHaveLength(1);
    expect(transfers[0]).toMatchObject({ amount: '1800', msisdn: '22961000007', status: 'SUCCESSFUL' });
    expect(await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).toMatchObject({ status: 'PAID' });
  });

  it('rapprochement quotidien contre MTN : aucun écart quand tout concorde', async () => {
    const { ReconciliationService } = await import('../src/payments/reconciliation.service');
    const report = await app.get(ReconciliationService).runDaily(new Date());
    expect(report.checked).toBeGreaterThan(0);
    const open = await s.prisma.reconciliationDiscrepancy.findMany({ where: { status: 'OPEN', kind: { in: ['LEDGER_WITHOUT_DEBIT', 'REFUND_NOT_CONFIRMED', 'PAYOUT_NOT_CONFIRMED', 'AMOUNT_MISMATCH'] } } });
    expect(open).toEqual([]);
  });
});
