import type { ReservationItem } from './api-types';

/** Prochain trajet : première réservation acceptée dont le trajet n'est ni terminé ni annulé, la plus proche en tête. */
export function nextTrip<T extends Pick<ReservationItem, 'status'> & { trip: Pick<ReservationItem['trip'], 'status' | 'departureAt'> }>(items: T[]): T | undefined {
  return items
    .filter((b) => b.status === 'ACCEPTED' && b.trip.status !== 'COMPLETED' && b.trip.status !== 'CANCELLED')
    .sort((a, b) => new Date(a.trip.departureAt).getTime() - new Date(b.trip.departureAt).getTime())[0];
}
