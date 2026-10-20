/** Mode de réservation d'un trajet (cahier des charges 4.3) : choisi par le conducteur, figé sur chaque réservation. */
export type BookingMode = 'AUTOMATIC' | 'MANUAL';

export const BOOKING_MODE_LABEL: Record<BookingMode, string> = {
  AUTOMATIC: 'Confirmation immédiate',
  MANUAL: 'Sur demande',
};

/** Explication courte, à afficher sous le choix ou sur la fiche du trajet. */
export const BOOKING_MODE_HELP: Record<BookingMode, string> = {
  AUTOMATIC: 'Votre place est confirmée dès le paiement.',
  MANUAL: 'Le conducteur examine chaque demande et la confirme ou la refuse.',
};

export const bookingModeLabel = (mode: BookingMode | null | undefined): string => (mode ? BOOKING_MODE_LABEL[mode] : BOOKING_MODE_LABEL.AUTOMATIC);
