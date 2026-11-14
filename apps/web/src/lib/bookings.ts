/*
 * Copie de apps/mobile/src/lib/bookings.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
import type { HistoryItem, ReservationItem } from './api-types';

export type BookingBucket = 'upcoming' | 'done' | 'cancelled';

export const BUCKET_LABELS: Record<BookingBucket, string> = { upcoming: 'À venir', done: 'Terminées', cancelled: 'Annulées' };

/** Onglet d'une réservation : annulées/refusées/expirées, terminées (trajet passé) ou à venir (y compris en attente de paiement). */
export function bucketOf(b: Pick<ReservationItem, 'status' | 'phase'>): BookingBucket {
  if (b.status === 'CANCELLED' || b.status === 'REJECTED' || b.status === 'EXPIRED') return 'cancelled';
  return b.phase === 'PAST' ? 'done' : 'upcoming';
}

/** Montant payé par trajet (paiements retenus, non échoués), d'après l'historique des transactions. */
export function paidByTrip(items: Pick<HistoryItem, 'type' | 'status' | 'tripId' | 'amountXof'>[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) {
    if (i.type !== 'PAYMENT' || i.status === 'FAILED' || i.status === 'PENDING') continue;
    out[i.tripId] = (out[i.tripId] ?? 0) + i.amountXof;
  }
  return out;
}

/** Prochaine échéance de paiement parmi les réservations en attente de paiement (pour le rappel de l'accueil). */
export function nextPaymentDue(items: Pick<ReservationItem, 'id' | 'status' | 'expiresAt'>[], now: Date = new Date()): Pick<ReservationItem, 'id' | 'expiresAt'> | null {
  const due = items
    .filter((b) => b.status === 'AWAITING_PAYMENT' && b.expiresAt && new Date(b.expiresAt).getTime() > now.getTime())
    .sort((a, b) => new Date(a.expiresAt!).getTime() - new Date(b.expiresAt!).getTime());
  return due[0] ?? null;
}
