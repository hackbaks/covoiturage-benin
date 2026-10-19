/** Clé d'idempotence d'un complément : liée au paiement et au changement, jamais rejouable pour obtenir un avantage gratuit. */
import { ConflictException } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Complément de paiement : clé d’idempotence (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const seatsLeft = async (tripId: string) => (await s.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;
  const consentWith = (key: string) => ({ key, method: 'MTN_MOMO', phone: GOOD_PHONE });

  it('une clé déjà consommée sur un autre paiement ne donne aucune place gratuite', async () => {
    const a = await k.accepted({ price: 1000 });
    const key = k.key();
    await s.changes.changeSeats(a.pax.id, a.booking.id, 2, new Date(), consentWith(key));
    expect((await k.payment(a.booking.id)).passengerPaysXof).toBe(2000);

    // Même passager, autre réservation payée : la même clé est rejouée
    const trip = await fx.trip(a.driver, 3, 30, 1000);
    const booking = await s.bookings.create(a.pax.id, { tripId: trip.id, seats: 1 });
    await k.pay(a.pax, booking.id);
    await s.bookings.accept(a.driver.id, booking.id);
    const charges = s.provider.executed.charge;
    const before = await seatsLeft(trip.id);

    const error = await s.changes.changeSeats(a.pax.id, booking.id, 2, new Date(), consentWith(key)).catch((e) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect(s.provider.executed.charge).toBe(charges);
    expect(await seatsLeft(trip.id)).toBe(before);
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).seats).toBe(1);
    expect((await k.payment(booking.id)).passengerPaysXof).toBe(1000);
  });

  it('une clé déjà consommée sur le même paiement ne couvre pas un autre changement de places', async () => {
    const a = await k.accepted({ price: 1000 });
    const key = k.key();
    await s.changes.changeSeats(a.pax.id, a.booking.id, 2, new Date(), consentWith(key));
    const charges = s.provider.executed.charge;

    const error = await s.changes.changeSeats(a.pax.id, a.booking.id, 3, new Date(), consentWith(key)).catch((e) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect(s.provider.executed.charge).toBe(charges);
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: a.booking.id } })).seats).toBe(2);
    expect((await k.payment(a.booking.id)).passengerPaysXof).toBe(2000);
  });

  it('un enregistrement ancien sans paiement associé est refusé (409), aucun relèvement sans débit', async () => {
    const a = await k.accepted({ price: 1000 });
    const key = k.key();
    await s.prisma.idempotencyRecord.create({ data: { scope: 'topup', key, userId: a.pax.id, response: { chargedXof: 1000 } } });
    const error = await s.changes.changeSeats(a.pax.id, a.booking.id, 2, new Date(), consentWith(key)).catch((e) => e);
    expect(error).toBeInstanceOf(ConflictException);
    expect((await k.payment(a.booking.id)).passengerPaysXof).toBe(1000);
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: a.booking.id } })).seats).toBe(1);
  });

  it('complément débité mais non enregistré : écart TOPUP_UNRECORDED ouvert, places remises, paiement inchangé', async () => {
    const a = await k.accepted({ price: 1000 });
    const key = k.key();
    const spy = jest.spyOn(s.adjustments, 'applyAmounts').mockRejectedValueOnce(new Error('panne base simulée'));
    try {
      await expect(s.changes.changeSeats(a.pax.id, a.booking.id, 2, new Date(), consentWith(key))).rejects.toThrow();
    } finally {
      spy.mockRestore();
    }
    const payment = await k.payment(a.booking.id);
    expect(payment.passengerPaysXof).toBe(1000);
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: a.booking.id } })).seats).toBe(1);
    const gap = await s.prisma.reconciliationDiscrepancy.findFirstOrThrow({ where: { paymentId: payment.id, kind: 'TOPUP_UNRECORDED' } });
    expect(gap).toMatchObject({ status: 'OPEN', providerXof: 1000 });
  });
});
