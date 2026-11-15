export const REPORT_REASONS = [
  { value: 'SAFETY', label: 'Sécurité' },
  { value: 'DANGEROUS_DRIVING', label: 'Conduite dangereuse' },
  { value: 'HARASSMENT', label: 'Harcèlement' },
  { value: 'OVERCHARGING', label: 'Participation excessive' },
  { value: 'NO_SHOW', label: 'Absence' },
  { value: 'FRAUD', label: 'Fraude' },
  { value: 'OTHER', label: 'Autre' },
];

export interface ReportContext {
  bookingId?: string;
  tripId?: string;
  targetId?: string;
}

/** Corps du signalement : la personne visée n'est envoyée que sans réservation ni trajet (l'API la déduit alors du contexte). */
export function reportBody(reason: string, details: string, ctx: ReportContext) {
  return { reason, bookingId: ctx.bookingId, tripId: ctx.tripId, targetId: ctx.bookingId || ctx.tripId ? undefined : ctx.targetId, details: details.trim() || undefined };
}
