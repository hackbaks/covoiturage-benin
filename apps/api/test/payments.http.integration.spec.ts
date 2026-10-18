/** Paiements par HTTP : droits, validation, idempotence, paramètres financiers et export — sur PostGIS réel. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ??= 'a'.repeat(32);
process.env.JWT_REFRESH_SECRET ??= 'b'.repeat(32);
process.env.JOBS_ENABLED = 'false';

import { AppModule } from '../src/app.module';
import { DEFAULT_CANCELLATION, DEFAULT_COMMISSION } from '../src/payments/money';
import { Fixture, buildServices } from './helpers';
import { GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Paiements (HTTP, PostGIS)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const api = () => request(app.getHttpServer());

  async function auth(userId: string) {
    const session = await s.prisma.authSession.create({
      data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000), authenticatedAt: new Date() },
    });
    return `Bearer ${await jwt.signAsync({ sub: userId, sid: session.id })}`;
  }

  beforeAll(async () => {
    await s.prisma.$connect();
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    jwt = app.get(JwtService);
  }, 90_000);

  afterAll(async () => {
    await s.settings.set('commission', DEFAULT_COMMISSION);
    await s.settings.set('cancellation', DEFAULT_CANCELLATION);
    await s.settings.set('payouts.delayHours', 24);
    await s.prisma.setting.deleteMany({ where: { key: { in: ['commission', 'cancellation', 'payouts.delayHours'] } } });
    await app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  describe('paramètres financiers', () => {
    it('expose publiquement la commission et la politique d’annulation', async () => {
      const commission = await api().get('/api/v1/commissions/config').expect(200);
      expect(commission.body).toMatchObject({ commission: { mode: 'PERCENT', chargedTo: 'DRIVER' }, paymentsEnabled: true });
      const policy = await api().get('/api/v1/cancellation-policy').expect(200);
      expect(policy.body.tiers.length).toBeGreaterThan(0);
    });

    it('POST /commissions/config : réservé à la finance, valide, et change la commission servie', async () => {
      const finance = await fx.admin('FINANCE');
      const post = (token: string, body: unknown) => api().post('/api/v1/commissions/config').set('Authorization', token).send(body as object);
      const before = (await api().get('/api/v1/commissions/config').expect(200)).body.commission;
      await post('', { mode: 'PERCENT', value: 7, chargedTo: 'DRIVER' }).expect(401);
      await post(await auth((await fx.user()).id), { mode: 'PERCENT', value: 7, chargedTo: 'DRIVER' }).expect(403);
      const token = await auth(finance.id);
      await post(token, { mode: 'PERCENT', value: 80, chargedTo: 'DRIVER' }).expect(400);
      await post(token, { mode: 'PERCENT', value: 7, chargedTo: 'PASSENGER' }).expect(201);
      expect((await api().get('/api/v1/commissions/config').expect(200)).body.commission).toMatchObject({ mode: 'PERCENT', value: 7, chargedTo: 'PASSENGER' });
      await post(token, before).expect(201);
    });

    it('réserve la modification à la finance, valide les valeurs et l’audite', async () => {
      const finance = await fx.admin('FINANCE');
      const moderator = await fx.admin('MODERATION');
      const user = await fx.user();
      const put = (path: string, token: string, body: unknown) => api().put(`/api/v1/admin/settings/${path}`).set('Authorization', token).send(body as object);

      await put('commission', '', { mode: 'PERCENT', value: 12, chargedTo: 'DRIVER' }).expect(401);
      await put('commission', await auth(user.id), { mode: 'PERCENT', value: 12, chargedTo: 'DRIVER' }).expect(403);
      await put('commission', await auth(moderator.id), { mode: 'PERCENT', value: 12, chargedTo: 'DRIVER' }).expect(403);

      const token = await auth(finance.id);
      await put('commission', token, { mode: 'PERCENT', value: 80, chargedTo: 'DRIVER' }).expect(400);
      await put('commission', token, { mode: 'FIXED', value: 12.5, chargedTo: 'DRIVER' }).expect(400);
      await put('commission', token, { mode: 'AUTRE', value: 5, chargedTo: 'DRIVER' }).expect(400);
      await put('commission', token, { mode: 'PERCENT', value: 12, chargedTo: 'DRIVER', extra: 1 }).expect(400);
      const ok = await put('commission', token, { mode: 'PERCENT', value: 12, chargedTo: 'PASSENGER' }).expect(200);
      expect(ok.body).toEqual({ key: 'commission', value: { mode: 'PERCENT', value: 12, chargedTo: 'PASSENGER' } });
      expect((await api().get('/api/v1/commissions/config')).body.commission).toMatchObject({ value: 12, chargedTo: 'PASSENGER' });

      await put('cancellation', token, { tiers: [] }).expect(400);
      await put('cancellation', token, { tiers: [{ minHours: 5, penaltyPct: 10 }] }).expect(400); // dernier palier ≠ 0 h
      await put('cancellation', token, { tiers: [{ minHours: 12, penaltyPct: 0 }, { minHours: 0, penaltyPct: 30 }] }).expect(200);
      expect((await api().get('/api/v1/cancellation-policy')).body.tiers).toHaveLength(2);

      await api().post('/api/v1/payouts/schedule').set('Authorization', token).send({ delayHours: -1 }).expect(400);
      await api().post('/api/v1/payouts/schedule').set('Authorization', await auth(moderator.id)).send({ delayHours: 48 }).expect(403);
      await api().post('/api/v1/payouts/schedule').set('Authorization', token).send({ delayHours: 48 }).expect(201);
      expect(await s.settings.payoutDelayHours()).toBe(48);

      const audits = await s.prisma.auditLog.findMany({ where: { actorId: finance.id, action: 'FINANCE_SETTING_CHANGED' } });
      expect(audits.map((a) => a.targetId).sort()).toEqual(['cancellation', 'commission', 'payouts.delayHours']);
      // Le paramètre générique reste servi par l'autre contrôleur pour les autres clés.
      await api().put('/api/v1/admin/settings/booking.responseHours').set('Authorization', await auth((await fx.admin('SUPER_ADMIN')).id)).send({ value: 12, reason: 'Ajustement de test' }).expect(200);
      await api().put('/api/v1/admin/settings/booking.responseHours').set('Authorization', await auth((await fx.admin('SUPER_ADMIN')).id)).send({ value: 12 }).expect(400); // motif obligatoire
    });
  });

  describe('paiement', () => {
    it('exige l’authentification, l’en-tête Idempotency-Key et un corps valide', async () => {
      const { trip } = await k.trip();
      const { pax, booking } = await k.book(trip.id);
      const token = await auth(pax.id);
      const body = { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE };
      await api().post('/api/v1/payments/process').send(body).expect(401);
      await api().post('/api/v1/payments/process').set('Authorization', token).send(body).expect(400);
      await api().post('/api/v1/payments/process').set('Authorization', token).set('Idempotency-Key', 'abcdefgh1').send({ ...body, method: 'BITCOIN' }).expect(400);
      await api().post('/api/v1/payments/process').set('Authorization', token).set('Idempotency-Key', 'abcdefgh1').send({ ...body, phone: 'abc' }).expect(400);
      await api().post('/api/v1/payments/process').set('Authorization', token).set('Idempotency-Key', 'abcdefgh1').send({ ...body, amountXof: 1 }).expect(400); // pas de montant client
    });

    it('paye une fois : même clé, même réponse ; reçu et détail accessibles au payeur seulement', async () => {
      const { trip } = await k.trip({ price: 2000 });
      const { pax, booking } = await k.book(trip.id);
      const token = await auth(pax.id);
      const key = k.key();
      const send = () => api().post('/api/v1/payments/process').set('Authorization', token).set('Idempotency-Key', key).send({ bookingId: booking.id, method: 'ORANGE_MONEY', phone: GOOD_PHONE });

      const first = await send().expect(201);
      const second = await send().expect(201);
      expect(second.body).toEqual(first.body);
      expect(first.body).toMatchObject({ status: 'HELD', bookingStatus: 'PENDING', method: 'ORANGE_MONEY' });
      expect(JSON.stringify(first.body)).not.toContain(GOOD_PHONE);

      const id = first.body.paymentId;
      await api().get(`/api/v1/payments/${id}`).set('Authorization', token).expect(200);
      await api().get(`/api/v1/receipts/${id}`).set('Authorization', token).expect(200);
      await api().get(`/api/v1/payments/${id}`).set('Authorization', await auth((await fx.user()).id)).expect(404);
      await api().get('/api/v1/payments/pas-un-uuid').set('Authorization', token).expect(400);
    });

    it('fournit le devis avant réservation', async () => {
      const { trip } = await k.trip({ price: 1000 });
      const token = await auth((await fx.user()).id);
      const res = await api().get(`/api/v1/bookings/quote?tripId=${trip.id}&seats=2`).set('Authorization', token).expect(200);
      expect(res.body).toMatchObject({ priceXof: 1000, subtotalXof: 2000, paymentRequired: true });
      await api().get(`/api/v1/bookings/quote?tripId=${trip.id}&seats=0`).set('Authorization', token).expect(400);
      await api().get('/api/v1/bookings/quote?tripId=x').set('Authorization', token).expect(400);
    });
  });

  describe('historique et finance', () => {
    it('exporte l’historique en CSV et borne la pagination', async () => {
      const { pax } = await k.paid({ price: 1500 });
      const token = await auth(pax.id);
      const csv = await api().get('/api/v1/transactions/export?format=csv').set('Authorization', token).expect(200);
      expect(csv.headers['content-type']).toContain('text/csv');
      expect(csv.headers['content-disposition']).toContain('transactions.csv');
      expect(csv.text).toContain('PAYMENT');
      await api().get('/api/v1/transactions/export?format=pdf').set('Authorization', token).expect(400);
      await api().get('/api/v1/transactions/history?take=1000').set('Authorization', token).expect(400);
      await api().get('/api/v1/transactions/history?type=AUTRE').set('Authorization', token).expect(400);
      const history = await api().get('/api/v1/transactions/history?take=5').set('Authorization', token).expect(200);
      expect(history.body.items).toHaveLength(1);
    });

    it('réserve audit, synthèse, remboursement manuel et gel de reversement à la finance', async () => {
      const finance = await fx.admin('FINANCE');
      const support = await fx.admin('SUPPORT');
      const { booking } = await k.paid({ price: 2000 });
      const paymentId = (await k.payment(booking.id)).id;
      const asFinance = await auth(finance.id);
      const asSupport = await auth(support.id);
      const asUser = await auth((await fx.user()).id);

      for (const [method, path] of [
        ['get', '/api/v1/transactions/audit'],
        ['get', '/api/v1/admin/finance/summary'],
        ['post', `/api/v1/payments/${paymentId}/refund`],
        ['post', `/api/v1/disputes/${paymentId}/freeze-payout`],
        ['post', `/api/v1/disputes/${paymentId}/release`],
      ] as const) {
        await api()[method](path).set('Authorization', asUser).send({}).expect(403);
        await api()[method](path).set('Authorization', asSupport).send({}).expect(403);
      }

      await api().get('/api/v1/transactions/audit').set('Authorization', asFinance).expect(200);
      expect((await api().get('/api/v1/admin/finance/summary').set('Authorization', asFinance).expect(200)).body).toHaveProperty('collectedXof');
      await api().post(`/api/v1/disputes/${paymentId}/freeze-payout`).set('Authorization', asFinance).send({}).expect(400); // motif obligatoire
      await api().post(`/api/v1/disputes/${paymentId}/freeze-payout`).set('Authorization', asFinance).send({ reason: 'Litige ouvert' }).expect(200);
      await api().post(`/api/v1/disputes/${paymentId}/release`).set('Authorization', asFinance).expect(200);
      await api().post(`/api/v1/payments/${paymentId}/refund`).set('Authorization', asFinance).send({ amountXof: 100 }).expect(400); // motif obligatoire
      const refund = await api().post(`/api/v1/payments/${paymentId}/refund`).set('Authorization', asFinance).send({ reason: 'Erreur', amountXof: 2000 }).expect(200);
      expect(refund.body).toMatchObject({ refundXof: 2000 });
    });
  });
});
