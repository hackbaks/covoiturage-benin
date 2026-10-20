import type { RatingSummary, TripBooking } from '../api/types';
import { formatRating } from '../lib/format';

/** Places : réservées, restantes, taux d'occupation (0 à 1). `seatsAvailable` est la valeur de l'API. */
export function seatSummary(total: number, available: number) {
  const remaining = Math.max(0, Math.min(total, available));
  const booked = Math.max(0, total - remaining);
  return { booked, remaining, ratio: total > 0 ? booked / total : 0 };
}

export const remainingSeatsLabel = (remaining: number) => (remaining === 0 ? 'Complet' : `${remaining} place${remaining > 1 ? 's' : ''} restante${remaining > 1 ? 's' : ''}`);

/** Résumé de confiance d'un passager à partir de ses évaluations (aucune donnée inventée). */
export function trustLine(summary: Pick<RatingSummary, 'average' | 'count'> | undefined): string {
  if (!summary) return 'Évaluations indisponibles pour le moment.';
  if (summary.count === 0) return 'Pas encore d’évaluation.';
  return formatRating(summary.average, summary.count);
}

export const pendingOf = <T extends Pick<TripBooking, 'status'>>(list: T[]) => list.filter((b) => b.status === 'PENDING');
export const othersOf = <T extends Pick<TripBooking, 'status'>>(list: T[]) => list.filter((b) => b.status !== 'PENDING');
