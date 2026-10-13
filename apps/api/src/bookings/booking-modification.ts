/** Règles pures de modification d'une réservation (nombre de places). */

export const MODIFIABLE_STATUSES = ['PENDING', 'ACCEPTED'] as const;

/** Dernier instant où le passager peut encore modifier sa réservation. */
export function modificationDeadline(departureAt: Date, hoursBefore: number): Date {
  return new Date(departureAt.getTime() - hoursBefore * 3_600_000);
}

export function canModify(now: Date, departureAt: Date, hoursBefore: number): boolean {
  return now.getTime() <= modificationDeadline(departureAt, hoursBefore).getTime();
}

/** Variation du prix pour un changement de places (négatif = remboursement). Null si le prix est inconnu. */
export function priceDeltaXof(fareXof: number | null, fromSeats: number, toSeats: number): number | null {
  return fareXof === null ? null : (toSeats - fromSeats) * fareXof;
}
