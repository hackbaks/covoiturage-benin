/** Spécification 5 : parcours financier complet (collecte, séquestre, libération, reversement, litige) et calendrier. */
import { DEFAULT_COMMISSION } from '../src/payments/money';
import { Fixture, buildServices } from './helpers';
import { paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Spécification 5 : parcours financier complet (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const only = (paymentId: string) => ({ paymentIds: [paymentId] });

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: { in: ['commission', 'cancellation', 'payouts.delayHours', 'payments.enabled'] } } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });
  afterEach(async () => {
    await s.settings.set('commission', DEFAULT_COMMISSION);
    await s.settings.set('payouts.delayHours', 24);
  });

  it('collecte, séquestre, libération, commission déduite, reversement : chaque étape est tracée et les montants se recoupent', async () => {
    const finance = await fx.admin('FINANCE');
    const { driver, trip, booking, pax } = await k.accepted({ price: 2000 });
    const payment = await k.payment(booking.id);
    expect(payment).toMatchObject({ status: 'HELD', passengerPaysXof: 2000, commissionXof: 200, driverNetXof: 1800 });
    expect(payment.heldAt).not.toBeNull();
    expect(payment.providerRef).toBeTruthy();

    // Avant le reversement, le conducteur voit déjà le montant à recevoir.
    await k.runTrip(driver.id, trip.id, trip.departureAt);
    expect(await s.transactions.payouts(driver.id, {})).toMatchObject({ upcomingXof: 1800, paidXof: 0, frozenXof: 0 });

    await s.settlement.processPayouts(k.hours(new Date(), 30), 25, only(payment.id));
    expect(await s.transactions.payouts(driver.id, {})).toMatchObject({ upcomingXof: 0, paidXof: 1800 });

    const trail = await s.transactions.auditTrail(finance.id, { paymentId: payment.id });
    const byType = Object.fromEntries(trail.ledger.map((l) => [l.type, l.amountXof]));
    expect(byType).toEqual({ PAYMENT: 2000, COMMISSION: 200, PAYOUT: 1800 });
    expect(byType.PAYMENT).toBe(byType.COMMISSION + byType.PAYOUT);

    expect(JSON.stringify(await s.transactions.history(pax.id, {}))).toContain(payment.id);
    expect((await s.transactions.receipt(pax.id, payment.id)).amounts).toMatchObject({ passengerPaysXof: 2000, commissionXof: 200, driverNetXof: 1800 });
  });

  it('calendrier : un délai nul programme le reversement tout de suite, 72 h le repousse, sans toucher aux reversements déjà programmés', async () => {
    const early = await k.accepted({ price: 2000 });
    await k.runTrip(early.driver.id, early.trip.id, early.trip.departureAt);
    const earlyPayout = await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: (await k.payment(early.booking.id)).id } });

    await s.settings.set('payouts.delayHours', 0);
    const now = await k.accepted({ price: 2000 });
    await k.runTrip(now.driver.id, now.trip.id, now.trip.departureAt);
    const nowPayout = await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: (await k.payment(now.booking.id)).id } });
    expect(nowPayout.scheduledFor.getTime() - k.minutes(now.trip.departureAt, 40).getTime()).toBeLessThan(60_000); // fin du trajet simulée

    await s.settings.set('payouts.delayHours', 72);
    const late = await k.accepted({ price: 2000 });
    await k.runTrip(late.driver.id, late.trip.id, late.trip.departureAt);
    const latePayout = await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: (await k.payment(late.booking.id)).id } });
    expect(latePayout.scheduledFor.getTime() - k.minutes(late.trip.departureAt, 40).getTime()).toBeGreaterThan(71 * 3_600_000);

    const unchanged = await s.prisma.payout.findUniqueOrThrow({ where: { id: earlyPayout.id } });
    expect(unchanged.scheduledFor.getTime()).toBe(earlyPayout.scheduledFor.getTime());
  });

  it('litige : reversement suspendu puis repris à la levée, chaque décision de la finance est journalisée', async () => {
    const finance = await fx.admin('FINANCE');
    const { driver, trip, booking } = await k.accepted({ price: 2000 });
    await k.runTrip(driver.id, trip.id, trip.departureAt);
    const payment = await k.payment(booking.id);

    await s.payments.freezePayout(finance.id, payment.id, 'Réclamation du passager');
    expect(await s.settlement.processPayouts(k.hours(new Date(), 30), 25, only(payment.id))).toEqual({ paid: 0, failed: 0 });
    expect((await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).status).not.toBe('PAID');

    await s.payments.releaseDispute(finance.id, payment.id);
    expect(await s.settlement.processPayouts(k.hours(new Date(), 30), 25, only(payment.id))).toEqual({ paid: 1, failed: 0 });

    const actions = (await s.prisma.auditLog.findMany({ where: { targetId: payment.id, actorId: finance.id } })).map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['FINANCE_PAYOUT_FROZEN', 'FINANCE_DISPUTE_RELEASED']));
  });

  it('échec du reversement : repris plus tard, une seule écriture au grand livre', async () => {
    const { driver, trip, booking } = await k.accepted({ price: 2000 });
    await k.runTrip(driver.id, trip.id, trip.departureAt);
    const payment = await k.payment(booking.id);
    const due = k.hours(new Date(), 30);

    s.provider.failures.payout = 1;
    expect(await s.settlement.processPayouts(due, 25, only(payment.id))).toMatchObject({ paid: 0 });
    expect((await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).status).not.toBe('PAID');
    expect((await s.settlement.processPayouts(k.hours(due, 48), 25, only(payment.id))).paid).toBe(1);
    expect(await s.prisma.ledgerEntry.count({ where: { paymentId: payment.id, type: 'PAYOUT' } })).toBe(1);
  });
});
