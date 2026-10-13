import { BookingStatus } from '@prisma/client';

/** Machine à états d'une réservation. Tout autre passage est refusé. */
export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  AWAITING_PAYMENT: ['PENDING', 'EXPIRED', 'CANCELLED'],
  PENDING: ['ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED'],
  ACCEPTED: ['CANCELLED'],
  REJECTED: [],
  EXPIRED: [],
  CANCELLED: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return BOOKING_TRANSITIONS[from].includes(to);
}

/** Une demande n'est possible que s'il reste assez de temps au conducteur pour répondre. */
export const MIN_LEAD_FOR_REQUEST_MS = 20 * 60_000;
/** Le conducteur doit avoir répondu au plus tard 15 minutes avant le départ. */
const RESPONSE_MARGIN_MS = 15 * 60_000;
/** En dessous de ce délai avant le départ, une annulation par le passager est tracée comme tardive. */
export const LATE_CANCEL_MS = 60 * 60_000;
/** Un trajet peut être démarré jusqu'à 30 minutes avant l'heure prévue. */
export const START_EARLY_MS = 30 * 60_000;
/** Les évaluations restent possibles 7 jours après la fin du trajet. */
export const REVIEW_WINDOW_MS = 7 * 86_400_000;
/** La messagerie reste ouverte 24 h après la fin du trajet (objet oublié, remerciements). */
export const CHAT_AFTER_COMPLETION_MS = 24 * 3_600_000;

export function canRequest(now: Date, departureAt: Date): boolean {
  return departureAt.getTime() - now.getTime() >= MIN_LEAD_FOR_REQUEST_MS;
}

/** Échéance de réponse du conducteur : délai configuré, mais toujours avant le départ. */
export function responseDeadline(now: Date, departureAt: Date, delayHours: number): Date {
  const byDelay = now.getTime() + delayHours * 3_600_000;
  const byDeparture = departureAt.getTime() - RESPONSE_MARGIN_MS;
  return new Date(Math.max(now.getTime() + 60_000, Math.min(byDelay, byDeparture)));
}

export function isLateCancellation(now: Date, departureAt: Date): boolean {
  return departureAt.getTime() - now.getTime() < LATE_CANCEL_MS;
}
