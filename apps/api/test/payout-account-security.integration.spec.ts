/** Compte de reversement : alerte de l'ancien numéro, délai de carence, plafonds d'envoi de SMS. */
import { ConflictException } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { paymentKit } from './payments.helpers';
import { SettlementService } from '../src/payments/settlement.service';
import { StubPaymentProvider } from '../src/payments/stub.provider';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

class RealLike extends StubPaymentProvider {
  override readonly name: string = 'mtn';
}

run('Compte de reversement : sécurité (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const PH = '+2296' + String(Date.now() % 1e5).padStart(5, '0');
  const unlock = (userId: string) => s.prisma.payoutAccount.update({ where: { userId }, data: { updatedAt: new Date(Date.now() - 120_000) } });
  const codeFor = (suffix: string) => s.texts.filter((t) => t.phone.endsWith(suffix) && /\d{6}/.test(t.message)).pop()!.message.match(/\d{6}/)![0];

  it('changement d’un numéro vérifié : ancien numéro et titulaire prévenus, reversements retenus 48 h', async () => {
    const ctx = await k.accepted({ price: 2000 });
    const driver = ctx.driver;
    await s.payoutAccounts.set(driver.id, { method: 'MTN_MOMO', phone: PH + '11' });
    await s.payoutAccounts.verify(driver.id, codeFor((PH + '11').slice(-8)));
    await k.runTrip(driver.id, ctx.trip.id, ctx.trip.departureAt);
    const payment = await k.payment(ctx.booking.id);

    await unlock(driver.id);
    const changedAt = new Date();
    await s.payoutAccounts.set(driver.id, { method: 'MTN_MOMO', phone: PH + '12' }, changedAt);
    await s.payoutAccounts.verify(driver.id, codeFor((PH + '12').slice(-8)), changedAt);

    expect(s.texts.some((t) => t.phone.endsWith((PH + '11').slice(-8)) && /remplac|modifi/i.test(t.message))).toBe(true);
    expect(await k.queued(driver.id, 'PAYOUT_ACCOUNT_CHANGED')).toBe(1);

    const real = new RealLike(0);
    const settlement = new SettlementService(s.prisma, real, s.notifications);
    const due = new Date(changedAt.getTime() + 30 * 3_600_000);
    // Dans le délai de carence : retenu
    await s.prisma.payout.update({ where: { paymentId: payment.id }, data: { lockedUntil: null } });
    expect(await settlement.processPayouts(due, 25, { paymentIds: [payment.id] })).toEqual({ paid: 0, failed: 0 });
    expect(real.executed.payout).toBe(0);
    const held = await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } });
    expect(held.status).toBe('PENDING');
    expect(held.lockedUntil!.getTime()).toBeGreaterThan(changedAt.getTime() + 47 * 3_600_000);
    // Après le délai : versé
    await s.prisma.payout.update({ where: { paymentId: payment.id }, data: { lockedUntil: null } });
    const after = new Date(changedAt.getTime() + 49 * 3_600_000);
    expect(await settlement.processPayouts(after, 25, { paymentIds: [payment.id] })).toEqual({ paid: 1, failed: 0 });
  });

  it('plafonne les SMS de vérification par utilisateur et par jour, première demande comprise', async () => {
    const u = await fx.user({ driver: true });
    for (let i = 0; i < 5; i++) {
      await s.payoutAccounts.set(u.id, { method: 'MTN_MOMO', phone: `${PH}2${i}` });
      await unlock(u.id);
    }
    await expect(s.payoutAccounts.set(u.id, { method: 'MTN_MOMO', phone: PH + '99' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('plafonne les SMS vers un même numéro de destination, quel que soit l’utilisateur', async () => {
    const phone = PH + '77';
    const sent = s.texts.length;
    for (let i = 0; i < 3; i++) {
      const u = await fx.user({ driver: true });
      await s.payoutAccounts.set(u.id, { method: 'MTN_MOMO', phone });
    }
    const u = await fx.user({ driver: true });
    await expect(s.payoutAccounts.set(u.id, { method: 'MTN_MOMO', phone })).rejects.toBeInstanceOf(ConflictException);
    expect(s.texts.length - sent).toBe(3);
  });
});
