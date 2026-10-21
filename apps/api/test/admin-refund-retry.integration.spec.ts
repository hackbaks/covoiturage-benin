/**
 * Reprise des remboursements en échec d'un trajet annulé par suspension (A13) — vraie base, vraie application HTTP.
 * `POST /admin/trips/:tripId/refunds/retry` : remise en file des seuls FAILED, jamais de double remboursement.
 */
import { AdminDriversService } from '../src/admin/admin-drivers.service';
import { PaymentProvider } from '../src/payments/provider';
import { SettlementService } from '../src/payments/settlement.service';
import { StubPaymentProvider } from '../src/payments/stub.provider';
import { bootApp } from './http-kit';
import { paymentKit } from './payments.helpers';
import { Fixture, buildTripServices, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const UNKNOWN = '99999999-9999-4999-8999-999999999999';

run('Reprise des remboursements d’un trajet annulé par suspension', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const adminDrivers = new AdminDriversService(s.prisma, s.storage, s.audit, s.settings, s.trips);
  let kit: Awaited<ReturnType<typeof bootApp>>;
  let settlement: SettlementService;
  let provider: StubPaymentProvider;
  let superAdmin: { id: string };
  const tok: Record<'super' | 'support' | 'moderation' | 'finance' | 'verification', string> = {} as never;

  const post = (tripId: string, auth?: string) => {
    const r = kit.api().post(`/api/v1/admin/trips/${tripId}/refunds/retry`);
    return auth ? r.set('Authorization', auth) : r;
  };
  const paymentIdOf = async (bookingId: string) => (await refundOf(bookingId)).paymentId;
  const refundOf = (bookingId: string) => s.prisma.refund.findFirstOrThrow({ where: { payment: { bookingId } } });
  const ledger = async (bookingId: string) => s.prisma.ledgerEntry.count({ where: { type: 'REFUND', paymentId: await paymentIdOf(bookingId) } });
  const queue = async (tripId: string) => {
    const body = (await kit.api().get('/api/v1/admin/trips/suspension-cancelled?take=100').set('Authorization', tok.moderation).expect(200)).body;
    return body.items.find((i: { tripId: string }) => i.tripId === tripId);
  };

  /** Conducteur suspendu, deux passagers payés remboursés (a : après recherche de remplacement, p : tout de suite). */
  async function scenario() {
    const driver = await fx.user({ driver: true });
    const [pa, pp] = [await fx.user(), await fx.user()];
    const t = await makeTrip(s, driver, { fare: 1000, seats: 3, hours: 4 });
    const a = await s.bookings.create(pa.id, { tripId: t.id });
    await k.pay(pa, a.id);
    await s.bookings.accept(driver.id, a.id);
    const p = await s.bookings.create(pp.id, { tripId: t.id });
    await k.pay(pp, p.id);
    await adminDrivers.setSuspended(superAdmin.id, driver.id, true, 'Plainte');
    const rc = await s.prisma.replacementCase.findFirstOrThrow({ where: { bookingId: a.id } });
    await s.replacement.refundCase(rc.id, 'REFUND_NO_ALTERNATIVE');
    return { driver, trip: t, a, p };
  }

  jest.setTimeout(240_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    kit = await bootApp(s);
    settlement = kit.app.get(SettlementService);
    provider = kit.app.get(PaymentProvider) as StubPaymentProvider;
    superAdmin = await fx.admin('SUPER_ADMIN');
    tok.super = await kit.auth(superAdmin.id);
    for (const r of ['support', 'moderation', 'finance', 'verification'] as const) tok[r] = await kit.auth((await fx.admin(r.toUpperCase() as 'SUPPORT')).id);
  });
  afterAll(async () => {
    try {
      await fx.cleanup();
    } finally {
      await kit.app.close();
      await s.prisma.$disconnect();
    }
  });

  it('seuls les FAILED sont remis en file puis versés ; un DONE n’est jamais repris ; aucun doublon si on rappelle ; audit écrit', async () => {
    const x = await scenario();
    const [payA, payP] = [await paymentIdOf(x.a.id), await paymentIdOf(x.p.id)];
    // a échoue puis dépasse le plafond de tentatives (bloqué) ; p est versé normalement.
    provider.failures.refund = 1;
    expect(await settlement.processRefunds(new Date(), 25, { paymentIds: [payA] })).toEqual({ done: 0, failed: 1 });
    await s.prisma.refund.updateMany({ where: { paymentId: payA }, data: { attempts: 6 } });
    expect(await settlement.processRefunds(new Date(Date.now() + 3_600_000), 25, { paymentIds: [payA] })).toEqual({ done: 0, failed: 0 }); // plafond : bloqué
    expect(await settlement.processRefunds(new Date(), 25, { paymentIds: [payP] })).toEqual({ done: 1, failed: 0 });
    const doneBefore = await refundOf(x.p.id);
    expect(doneBefore.status).toBe('DONE');
    expect((await queue(x.trip.id)).replacement).toMatchObject({ failed: 1, refunded: 1 });
    const executedBefore = provider.executed.refund;

    const res = await post(x.trip.id, tok.moderation).expect(200);
    expect(res.body).toEqual({ requeued: 1, alreadyDone: 1 });

    // a est versé une fois, p n'a pas bougé.
    expect(await refundOf(x.a.id)).toMatchObject({ status: 'DONE', attempts: 1 });
    expect(await ledger(x.a.id)).toBe(1);
    const doneAfter = await refundOf(x.p.id);
    expect(doneAfter).toEqual(doneBefore);
    expect(await ledger(x.p.id)).toBe(1);
    expect(provider.executed.refund - executedBefore).toBe(1);
    expect(await queue(x.trip.id)).toMatchObject({ replacement: { failed: 0, refunded: 2 } }); // non-régression de la file A13

    // On rappelle : rien de plus, aucun nouvel appel au prestataire.
    const again = await post(x.trip.id, tok.finance).expect(200);
    expect(again.body).toEqual({ requeued: 0, alreadyDone: 2 });
    expect(provider.executed.refund - executedBefore).toBe(1);
    expect(await ledger(x.a.id)).toBe(1);

    const logs = await s.prisma.auditLog.findMany({ where: { action: 'TRIP_REFUNDS_RETRIED', targetId: x.trip.id }, orderBy: { createdAt: 'asc' } });
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({ actorId: expect.any(String), targetType: 'Trip', metadata: { requeued: 1, alreadyDone: 1, processed: { done: 1, failed: 0 } } });
    expect(logs[1].metadata).toMatchObject({ requeued: 0, alreadyDone: 2 });
  });

  it('un échec persistant est remis en file puis reste FAILED (tentatives repartent de zéro, un seul appel)', async () => {
    const x = await scenario();
    const payA = await paymentIdOf(x.a.id);
    provider.failures.refund = 2;
    await settlement.processRefunds(new Date(), 25, { paymentIds: [payA] });
    await s.prisma.refund.updateMany({ where: { paymentId: payA }, data: { attempts: 6 } });

    const res = await post(x.trip.id, tok.super).expect(200);
    expect(res.body).toEqual({ requeued: 1, alreadyDone: 0 }); // p n'est pas encore versé : ni FAILED ni DONE
    expect(await refundOf(x.a.id)).toMatchObject({ status: 'FAILED', attempts: 1 });
    expect((await queue(x.trip.id)).replacement.failed).toBe(1);
    provider.failures.refund = 0;
  });

  it('rôles : 401 sans jeton, 403 pour le support et la vérification, autorisé pour modération, finance et super-administrateur', async () => {
    const x = await scenario();
    await post(x.trip.id).expect(401);
    await post(x.trip.id, tok.support).expect(403);
    await post(x.trip.id, tok.verification).expect(403);
    const user = await kit.auth((await fx.user()).id);
    await post(x.trip.id, user).expect(403);
    for (const r of ['moderation', 'finance', 'super'] as const) await post(x.trip.id, tok[r]).expect(200);
    expect(await s.prisma.auditLog.count({ where: { action: 'TRIP_REFUNDS_RETRIED', targetId: x.trip.id } })).toBe(3); // les refus ne tracent rien
  });

  it('validation : identifiant non UUID 400, trajet inconnu 404, trajet non annulé par suspension 409 (rien de touché)', async () => {
    await post('pas-un-uuid', tok.moderation).expect(400);
    await post(UNKNOWN, tok.moderation).expect(404);
    const plain = await scenario();
    const driver = await fx.user({ driver: true });
    const t = await makeTrip(s, driver, { fare: 1000, seats: 2, hours: 5 });
    const pax = await fx.user();
    const b = await s.bookings.create(pax.id, { tripId: t.id });
    await k.pay(pax, b.id);
    await kit.api().post(`/api/v1/trips/${t.id}/cancel`).set('Authorization', await kit.auth(driver.id)).expect(200); // annulation par le conducteur
    // Un FAILED sur ce trajet-là n'est pas repris par cette route.
    await s.prisma.refund.updateMany({ where: { payment: { bookingId: b.id } }, data: { status: 'FAILED', attempts: 6 } });
    await post(t.id, tok.moderation).expect(409);
    await post(plain.trip.id, tok.moderation).send({ requeued: 9 }).expect(200); // corps ignoré : la route n'en lit aucun
    expect(await s.prisma.refund.findFirstOrThrow({ where: { payment: { bookingId: b.id } } })).toMatchObject({ status: 'FAILED', attempts: 6 });
    expect(await s.prisma.auditLog.count({ where: { action: 'TRIP_REFUNDS_RETRIED', targetId: t.id } })).toBe(0);
  });

  it('ne reprend que les remboursements du trajet demandé', async () => {
    const x = await scenario();
    const y = await scenario();
    provider.failures.refund = 2;
    await settlement.processRefunds(new Date(), 25, { paymentIds: [await paymentIdOf(x.a.id), await paymentIdOf(y.a.id)] });
    await s.prisma.refund.updateMany({ where: { payment: { bookingId: { in: [x.a.id, y.a.id] } } }, data: { attempts: 6 } });
    expect((await post(x.trip.id, tok.moderation).expect(200)).body.requeued).toBe(1);
    expect(await refundOf(x.a.id)).toMatchObject({ status: 'DONE' });
    expect(await refundOf(y.a.id)).toMatchObject({ status: 'FAILED', attempts: 6 });
    provider.failures.refund = 0;
  });
});
