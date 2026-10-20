import { BOOKING_MODE_LABEL, type BookingMode } from '../lib/booking-mode';
import type { BookingStatus } from '../api/types';
import type { Tone } from '../lib/format';

/** Filtre de recherche : « Tous » ou un mode précis. */
export type ModeFilter = 'ALL' | BookingMode;

export const MODE_FILTER_OPTIONS: { value: ModeFilter; label: string }[] = [
  { value: 'ALL', label: 'Tous' },
  { value: 'AUTOMATIC', label: BOOKING_MODE_LABEL.AUTOMATIC },
  { value: 'MANUAL', label: BOOKING_MODE_LABEL.MANUAL },
];

export const modeToFilter = (m: BookingMode | null | undefined): ModeFilter => m ?? 'ALL';
export const filterToMode = (f: ModeFilter): BookingMode | null => (f === 'ALL' ? null : f);

/** Lit un mode venu d'un paramètre de route ou d'une recherche sauvegardée ; toute autre valeur est ignorée. */
export function parseMode(v: unknown): BookingMode | null {
  return v === 'AUTOMATIC' || v === 'MANUAL' ? v : null;
}

/** Pastille du mode sur une carte : le libellé accompagne toujours la teinte. */
export function modeBadge(mode: BookingMode | null | undefined): { text: string; tone: Tone } | null {
  if (!mode) return null;
  return { text: BOOKING_MODE_LABEL[mode], tone: mode === 'AUTOMATIC' ? 'good' : 'neutral' };
}

/** Message de fin de réservation : décidé par l'état réel de la réservation (le mode seul ne garantit rien). */
export function reservationOutcome(status: BookingStatus | string | undefined, mode: BookingMode | null | undefined): { title: string; text: string; tone: 'good' | 'warn' } {
  if (status === 'ACCEPTED') return { title: 'Réservation confirmée', text: 'Ta place est confirmée.', tone: 'good' };
  if (mode === 'AUTOMATIC') {
    return { title: 'Demande envoyée au conducteur', text: 'La confirmation immédiate n’a pas pu aboutir : le conducteur doit valider ta demande.', tone: 'warn' };
  }
  return { title: 'Demande envoyée au conducteur', text: 'Le conducteur examine ta demande et la confirme ou la refuse. Tu seras prévenu(e) par notification.', tone: 'warn' };
}

/** Texte sous le bouton de réservation, selon le mode et l'obligation de paiement. */
export function bookingHint(mode: BookingMode | null | undefined, paymentRequired: boolean): string {
  if (paymentRequired) {
    return mode === 'AUTOMATIC'
      ? 'Tu paies par Mobile Money à l’étape suivante. Le montant reste en sécurité tant que le trajet n’a pas eu lieu ; ta place est confirmée dès le paiement.'
      : 'Tu paies par Mobile Money à l’étape suivante. Le montant reste en sécurité tant que le trajet n’a pas eu lieu ; le conducteur répond ensuite à ta demande.';
  }
  return mode === 'AUTOMATIC' ? 'Ta place est confirmée dès l’envoi de ta réservation.' : 'Le conducteur a un délai pour répondre ; ta place n’est confirmée qu’à son acceptation.';
}
