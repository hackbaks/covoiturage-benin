import type { Booking } from './api-types';

/** Où aller après la création d'une réservation : le paiement si elle l'attend, sinon son détail. */
export function bookingDestination(b: Pick<Booking, 'id' | 'status'>): string {
  return b.status === 'AWAITING_PAYMENT' ? `/app/paiement/${b.id}` : `/app/reservation/${b.id}`;
}
