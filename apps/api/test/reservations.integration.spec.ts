/** Spécification 8 : réservation, confirmation, places en direct, doubles réservations — sur PostGIS réel. */
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Réservation et confirmation (spécification 8)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const kit = paymentKit(s, fx);
  jest.setTimeout(60_000);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: 'payments.enabled' } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const seatsOf = async (tripId: string) => (await s.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;

  it('double réservation impossible : dix demandes simultanées du même passager créent une seule réservation', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await fx.trip(driver, 3);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => s.bookings.create(pax.id, { tripId: trip.id })));
    expect(await s.prisma.booking.count({ where: { tripId: trip.id, passengerId: pax.id } })).toBe(1);
    for (const f of results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[]) expect(f.reason).toBeInstanceOf(ConflictException);
    expect(await s.prisma.notification.count({ where: { userId: driver.id, type: 'BOOKING_REQUESTED', channel: 'PUSH' } })).toBe(1);
  });

  it('la dernière place va à un seul des passagers acceptés en même temps', async () => {
    const driver = await fx.user({ driver: true });
    const trip = await fx.trip(driver, 1);
    const paxs = await Promise.all([fx.user(), fx.user(), fx.user()]);
    const bookings = await Promise.all(paxs.map((p) => s.bookings.create(p.id, { tripId: trip.id })));
    const res = await Promise.allSettled(bookings.map((b) => s.bookings.accept(driver.id, b.id)));
    expect(res.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await seatsOf(trip.id)).toBe(0);
  });

  it('acceptation : places réduites aussitôt, conducteur prévenu avec les places restantes, puis « complet » et alerte de capacité', async () => {
    const driver = await fx.user({ driver: true });
    const trip = await fx.trip(driver, 3);
    const a = await fx.user();
    const b = await fx.user();
    const ba = await s.bookings.create(a.id, { tripId: trip.id, seats: 1 });
    await s.bookings.accept(driver.id, ba.id);
    expect(await seatsOf(trip.id)).toBe(2);
    const confirmed = await s.prisma.notification.findFirstOrThrow({ where: { userId: driver.id, type: 'BOOKING_CONFIRMED', channel: 'PUSH' } });
    expect(confirmed.payload).toMatchObject({ bookingId: ba.id, seats: 1, seatsLeft: 2 });
    expect(await s.prisma.notification.count({ where: { userId: driver.id, type: 'TRIP_FULL' } })).toBe(0);

    const bb = await s.bookings.create(b.id, { tripId: trip.id, seats: 2 });
    await s.bookings.accept(driver.id, bb.id);
    expect(await seatsOf(trip.id)).toBe(0);
    expect(await s.prisma.notification.count({ where: { userId: driver.id, type: 'TRIP_FULL', channel: 'PUSH' } })).toBe(1);
  });

  it('confirm : rejouable, réservé au passager, refusé tant que le paiement manque', async () => {
    await s.settings.set('payments.enabled', true);
    const { driver, trip } = await kit.trip({ price: 2000 });
    const { pax, booking } = await kit.book(trip.id, 2);
    expect(booking.status).toBe('AWAITING_PAYMENT');
    await expect(s.bookings.confirm(pax.id, booking.id)).rejects.toBeInstanceOf(ConflictException);
    await expect(s.bookings.confirm(driver.id, booking.id)).rejects.toBeInstanceOf(NotFoundException);

    await kit.pay(pax, booking.id);
    const first = await s.bookings.confirm(pax.id, booking.id);
    expect(first).toMatchObject({ confirmed: true, booking: { status: 'PENDING' }, paymentStatus: 'HELD' });
    await s.bookings.confirm(pax.id, booking.id);
    expect(await kit.queued(driver.id, 'BOOKING_REQUESTED')).toBe(1);
  });

  it('confirm répare une annonce manquée : le conducteur est prévenu une seule fois', async () => {
    await s.settings.set('payments.enabled', true);
    const { driver, trip } = await kit.trip({ price: 2000 });
    const { pax, booking } = await kit.book(trip.id, 1);
    await kit.pay(pax, booking.id);
    await s.prisma.notification.deleteMany({ where: { userId: driver.id, type: 'BOOKING_REQUESTED' } });
    await s.prisma.bookingEvent.deleteMany({ where: { bookingId: booking.id, type: 'REQUESTED' } });
    await s.bookings.confirm(pax.id, booking.id);
    await s.bookings.confirm(pax.id, booking.id);
    expect(await kit.queued(driver.id, 'BOOKING_REQUESTED')).toBe(1);
  });

  it('liste côté conducteur : demandes reçues sans numéro de téléphone ni demande non payée', async () => {
    await s.settings.set('payments.enabled', true);
    const { driver, trip } = await kit.trip({ price: 2000 });
    const unpaid = await kit.book(trip.id, 1);
    const paid = await kit.book(trip.id, 1);
    await kit.pay(paid.pax, paid.booking.id);
    const rows = await s.bookings.asDriver(driver.id);
    expect(rows.map((r) => r.id)).toEqual([paid.booking.id]);
    expect(JSON.stringify(rows)).not.toContain('phone');
    expect(unpaid.booking.status).toBe('AWAITING_PAYMENT');
  });
});
