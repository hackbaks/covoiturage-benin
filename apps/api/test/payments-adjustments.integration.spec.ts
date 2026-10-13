/** Place modifiée et paiement (spécification 8.5) : complément avec consentement, remboursement proportionnel. */
import { ConflictException } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { BAD_PHONE, GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Modification des places d’une réservation payée (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const seats = async (tripId: string) => (await s.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;
  const consent = (phone = GOOD_PHONE) => ({ key: k.key(), method: 'MTN_MOMO', phone });

  it('refuse une augmentation sans consentement : places, paiement et réservation restent inchangés', async () => {
    const { pax, booking, trip } = await k.accepted({ price: 1000 });
    const before = await seats(trip.id);
    const error = await s.changes.changeSeats(pax.id, booking.id, 2).catch((e) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect(error.getResponse()).toMatchObject({ code: 'TOPUP_CONSENT_REQUIRED', amountXof: 1000 });
    expect(await seats(trip.id)).toBe(before);
    expect(await k.payment(booking.id)).toMatchObject({ passengerPaysXof: 1000, status: 'HELD' });
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).seats).toBe(1);
  });

  it('augmentation avec consentement : complément débité une fois, paiement relevé, grand livre complété', async () => {
    const { pax, booking, trip, driver } = await k.accepted({ price: 1000 });
    const c = consent();
    const res = await s.changes.changeSeats(pax.id, booking.id, 2, new Date(), c);
    expect(res).toMatchObject({ changed: true, booking: { seats: 2 }, paymentAdjustment: { deltaXof: 1000, handled: true } });
    const payment = await k.payment(booking.id);
    expect(payment).toMatchObject({ status: 'HELD', passengerPaysXof: 2000, subtotalXof: 2000, commissionXof: 200, driverNetXof: 1800 });
    expect(payment.passengerPaysXof).toBe(payment.driverNetXof + payment.commissionXof);
    const entries = await s.prisma.ledgerEntry.findMany({ where: { paymentId: payment.id, type: 'PAYMENT' }, orderBy: { createdAt: 'asc' } });
    expect(entries.map((e) => e.amountXof)).toEqual([1000, 1000]);
    expect(await seats(trip.id)).toBe(1);
    // Le montant relevé est reversé au conducteur à la fin du trajet
    await s.bookings.startTrip(driver.id, trip.id, new Date(trip.departureAt.getTime() - 10 * 60_000));
    await s.bookings.completeTrip(driver.id, trip.id, new Date(trip.departureAt.getTime() + 40 * 60_000));
    expect((await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).amountXof).toBe(1800);
  });

  it('un débit refusé annule la modification : rien n’est prélevé et les places sont rendues', async () => {
    const { pax, booking, trip } = await k.accepted({ price: 1000 });
    const before = await seats(trip.id);
    await expect(s.changes.changeSeats(pax.id, booking.id, 2, new Date(), consent(BAD_PHONE))).rejects.toThrow('Rien n’a été débité');
    expect(await seats(trip.id)).toBe(before);
    expect(await k.payment(booking.id)).toMatchObject({ passengerPaysXof: 1000 });
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).seats).toBe(1);
  });

  it('refuse de réutiliser la clé du paiement d’origine comme clé de complément', async () => {
    const { pax, booking } = await k.accepted({ price: 1000 });
    const original = (await k.payment(booking.id)).idempotencyKey;
    await expect(s.changes.changeSeats(pax.id, booking.id, 2, new Date(), { key: original, method: 'MTN_MOMO', phone: GOOD_PHONE })).rejects.toThrow('nouvelle clé');
    expect(s.provider.executed.charge).toBeGreaterThan(0);
  });

  it('diminution : remboursement partiel proportionnel, versé une fois, et reversement sur le solde', async () => {
    const { pax, booking, trip, driver } = await k.accepted({ price: 1000, hours: 6 });
    await s.changes.changeSeats(pax.id, booking.id, 3, new Date(), consent());
    const before = await k.payment(booking.id);
    expect(before.passengerPaysXof).toBe(3000);

    const res = await s.changes.changeSeats(pax.id, booking.id, 1);
    expect(res.paymentAdjustment).toMatchObject({ deltaXof: -2000, handled: true });
    const payment = await k.payment(booking.id);
    expect(payment).toMatchObject({ status: 'HELD', passengerPaysXof: 1000, commissionXof: 100, driverNetXof: 900 });
    const refunds = await s.prisma.refund.findMany({ where: { paymentId: payment.id } });
    expect(refunds).toMatchObject([{ amountXof: 2000, status: 'PENDING' }]);

    await s.settlement.processRefunds(new Date(), 25, { paymentIds: [payment.id] });
    await s.settlement.processRefunds(new Date(), 25, { paymentIds: [payment.id] });
    expect(await s.prisma.ledgerEntry.count({ where: { paymentId: payment.id, type: 'REFUND' } })).toBe(1);

    await s.bookings.startTrip(driver.id, trip.id, new Date(trip.departureAt.getTime() - 10 * 60_000));
    await s.bookings.completeTrip(driver.id, trip.id, new Date(trip.departureAt.getTime() + 40 * 60_000));
    expect((await s.prisma.payout.findUniqueOrThrow({ where: { paymentId: payment.id } })).amountXof).toBe(900);
  });

  it('refuse toute modification quand le paiement est en litige', async () => {
    const { pax, booking } = await k.accepted({ price: 1000 });
    const admin = await fx.admin('FINANCE');
    const payment = await k.payment(booking.id);
    await s.payments.freezePayout(admin.id, payment.id, 'Litige de test');
    await expect(s.changes.changeSeats(pax.id, booking.id, 2, new Date(), consent())).rejects.toThrow('en litige');
    expect((await k.payment(booking.id)).passengerPaysXof).toBe(1000);
  });
});
