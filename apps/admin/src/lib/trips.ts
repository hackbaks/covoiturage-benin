/** Statut affiché d'un trajet : un trajet programmé sans place libre est « Complet » (le statut stocké reste SCHEDULED). */
export function tripDisplayStatus(status: string, seatsAvailable: number | null | undefined): string {
  return status === 'SCHEDULED' && seatsAvailable === 0 ? 'FULL' : status;
}

export const TRIP_STATUSES = ['DRAFT', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'ARCHIVED'] as const;

/** Prix d'un trajet : « Gratuit » seulement pour un prix égal à 0, « — » quand il est inconnu. */
export function priceLabel(fareXof: number | null | undefined, format: (n: number) => string): string {
  if (fareXof === null || fareXof === undefined) return '—';
  return fareXof === 0 ? 'Gratuit' : format(fareXof);
}
