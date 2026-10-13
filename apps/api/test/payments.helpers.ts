import { randomUUID } from 'crypto';
import type { Fixture, Services } from './helpers';

export const GOOD_PHONE = '+22997000001';
/** Le fournisseur simulé refuse tout numéro finissant par 0000. */
export const BAD_PHONE = '+22997000000';

type Person = { id: string; vehicleId?: string };

/** Montage commun des tests d'argent : trajet payant, réservation, paiement. */
export function paymentKit(s: Services, fx: Fixture) {
  const key = () => `test-${randomUUID()}`;

  async function trip(opts: { price?: number; seats?: number; hours?: number } = {}) {
    const driver = await fx.user({ driver: true });
    const t = await fx.trip(driver, opts.seats ?? 3, opts.hours ?? 3, opts.price ?? 2000);
    return { driver, trip: t };
  }

  async function book(tripId: string, seats = 1, pax?: Person) {
    const passenger = pax ?? (await fx.user());
    const booking = await s.bookings.create(passenger.id, { tripId, seats });
    return { pax: passenger, booking };
  }

  const pay = (pax: Person, bookingId: string, phone = GOOD_PHONE, idempotencyKey = key()) =>
    s.payments.process(pax.id, idempotencyKey, { bookingId, method: 'MTN_MOMO', phone });

  /** Trajet, réservation et paiement réussi (fonds en séquestre, demande transmise au conducteur). */
  async function paid(opts: { price?: number; seats?: number; hours?: number; bookSeats?: number } = {}) {
    const { driver, trip: t } = await trip(opts);
    const { pax, booking } = await book(t.id, opts.bookSeats ?? 1);
    const outcome = await pay(pax, booking.id);
    return { driver, trip: t, pax, booking, outcome };
  }

  /** Paiement réussi puis acceptation par le conducteur. */
  async function accepted(opts: { price?: number; hours?: number } = {}) {
    const ctx = await paid(opts);
    await s.bookings.accept(ctx.driver.id, ctx.booking.id);
    return ctx;
  }

  const minutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
  const hours = (d: Date, h: number) => new Date(d.getTime() + h * 3_600_000);

  /** Démarre puis termine le trajet (les horaires sont ceux du trajet, le temps réel n'y est pour rien). */
  async function runTrip(driverId: string, tripId: string, departureAt: Date) {
    await s.bookings.startTrip(driverId, tripId, minutes(departureAt, -10));
    return s.bookings.completeTrip(driverId, tripId, minutes(departureAt, 40));
  }

  const payment = (bookingId: string) => s.prisma.payment.findFirstOrThrow({ where: { bookingId }, orderBy: { createdAt: 'desc' } });
  const queued = (userId: string, type: string) => s.prisma.notification.count({ where: { userId, type, channel: 'PUSH' } });

  return { key, trip, book, pay, paid, accepted, minutes, hours, runTrip, payment, queued };
}
