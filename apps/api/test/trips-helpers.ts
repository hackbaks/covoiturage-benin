import { BookingChangesService } from '../src/bookings/booking-changes.service';
import { BookingHistoryService } from '../src/bookings/booking-history.service';
import { AlertsService } from '../src/matching/alerts.service';
import { MatchingService } from '../src/matching/matching.service';
import { SavedSearchesService } from '../src/matching/saved-searches.service';
import { SuggestionsService } from '../src/matching/suggestions.service';
import { ReviewsService } from '../src/reviews/reviews.service';
import { TripLifecycleService } from '../src/trips/trip-lifecycle.service';
import { Fixture, Services, buildServices, COTONOU, PORTO_NOVO } from './helpers';

/** Services communs + ceux de la publication, de la recherche, des évaluations et de l'historique. */
export function buildTripServices() {
  const s = buildServices();
  const config: any = { get: () => true };
  const matching = new MatchingService(s.prisma, s.storage, s.settings);
  return {
    ...s,
    matching,
    alerts: new AlertsService(s.prisma, matching, s.notifications, config),
    reviews: new ReviewsService(s.prisma, s.audit, s.settings),
    lifecycle: new TripLifecycleService(s.prisma, s.trips, s.settings),
    saved: new SavedSearchesService(s.prisma, s.settings),
    suggestions: new SuggestionsService(s.prisma),
    changes: new BookingChangesService(s.prisma, s.notifications, s.settings),
    history: new BookingHistoryService(s.prisma, s.settings),
  };
}

export type TripServices = ReturnType<typeof buildTripServices>;

export const hours = (h: number) => new Date(Date.now() + h * 3_600_000);

/** Trajet Cotonou → Porto-Novo avec options (prix, horaire, places, brouillon…). */
export function makeTrip(
  s: TripServices,
  driver: { id: string; vehicleId: string },
  o: { fare?: number; hours?: number; seats?: number; draft?: boolean; bookingMode?: 'AUTOMATIC' | 'MANUAL'; preferences?: object; waypoints?: { label: string; lat: number; lng: number }[]; originLabel?: string } = {},
) {
  return s.trips.create(driver.id, {
    originLabel: o.originLabel ?? 'Cotonou',
    destinationLabel: 'Porto-Novo',
    origin: COTONOU,
    destination: PORTO_NOVO,
    departureAt: hours(o.hours ?? 3),
    seats: o.seats ?? 3,
    fareXof: o.fare,
    vehicleId: driver.vehicleId,
    preexistingDeclared: true,
    draft: o.draft,
    bookingMode: o.bookingMode,
    preferences: o.preferences as never,
    waypoints: o.waypoints,
  });
}

/** Réservation terminée (acceptée, trajet effectué) il y a `agoDays` jours. */
export async function completedBooking(s: TripServices, fx: Fixture, o: { agoDays?: number; driver?: { id: string; vehicleId: string }; passenger?: { id: string } } = {}) {
  const driver = o.driver ?? (await fx.user({ driver: true }));
  const pax = o.passenger ?? (await fx.user());
  const trip = await makeTrip(s, driver, { seats: 2 });
  const booking = await s.bookings.create(pax.id, { tripId: trip.id, seats: 1 });
  await s.bookings.accept(driver.id, booking.id);
  const done = new Date(Date.now() - (o.agoDays ?? 0) * 86_400_000);
  await s.bookings.startTrip(driver.id, trip.id, trip.departureAt);
  await s.bookings.completeTrip(driver.id, trip.id, done);
  return { driver, pax, trip, booking };
}

/** Évaluation insérée directement (sans parcours complet) pour fabriquer une réputation. */
export async function fakeReviews(s: TripServices, fx: Fixture, driver: { id: string; vehicleId: string }, ratings: number[]) {
  const trip = await makeTrip(s, driver, { seats: 1, hours: 6 });
  for (const rating of ratings) {
    const pax = await fx.user();
    const booking = await s.prisma.booking.create({ data: { tripId: trip.id, passengerId: pax.id, status: 'CANCELLED', completedAt: new Date() } });
    await s.prisma.review.create({ data: { bookingId: booking.id, authorId: pax.id, targetId: driver.id, rating } });
  }
  // Le trajet support n'est plus proposé à la recherche.
  await s.prisma.trip.update({ where: { id: trip.id }, data: { status: 'COMPLETED' } });
}

export { Fixture, COTONOU, PORTO_NOVO };
export type { Services };
