/**
 * Mode de réservation d'un trajet (cahier des charges 3.6).
 * - AUTOMATIC : chaque demande est acceptée d'office dès qu'elle est transmise au conducteur (et payée, si le trajet est payant),
 *   tant qu'il reste des places. Sinon elle reste en attente de décision manuelle.
 * - MANUAL : le conducteur accepte ou refuse dans le délai prévu.
 */
export const BOOKING_MODES = ['AUTOMATIC', 'MANUAL'] as const;
export type BookingModeValue = (typeof BOOKING_MODES)[number];

/** Mode d'un nouveau trajet : celui demandé, sinon la préférence du conducteur (acceptation automatique), sinon manuel. */
export function resolveBookingMode(requested: BookingModeValue | undefined, driverAutoAccept: boolean | null | undefined): BookingModeValue {
  if (requested) return requested;
  return driverAutoAccept ? 'AUTOMATIC' : 'MANUAL';
}
