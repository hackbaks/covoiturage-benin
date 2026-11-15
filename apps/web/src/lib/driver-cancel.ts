import type { TripBooking } from './api-types';

/** Passagers concernés par l'annulation (demandes en attente et réservations acceptées). */
export function affectedPassengers(list: Pick<TripBooking, 'status' | 'seats'>[]): { bookings: number; seats: number } {
  const active = list.filter((b) => b.status === 'PENDING' || b.status === 'ACCEPTED');
  return { bookings: active.length, seats: active.reduce((n, b) => n + b.seats, 0) };
}
