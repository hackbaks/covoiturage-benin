import { toCsv } from './csv';
import type { AuditEntry } from './finance';

/** Familles d'actions proposées en raccourci (l'API filtre par « contient », sans tenir compte de la casse). */
export const ACTION_CHIPS: [string, string][] = [
  ['FINANCE_', 'Finance'],
  ['IDENTITY_', 'Identité'],
  ['VEHICLE_', 'Véhicules'],
  ['REVIEW_', 'Évaluations'],
  ['SETTING_', 'Paramètres'],
  ['TRIP_', 'Trajets'],
  ['EXPORT', 'Exports'],
];

/** Types de cibles connus du journal, pour le filtre. */
export const TARGET_TYPES = ['User', 'Trip', 'Payment', 'Vehicle', 'Review', 'Setting'] as const;

/** Filtre côté serveur Next sur le type de cible (l'API ne le propose pas) ; valeur inconnue = pas de filtre. */
export function filterByTarget(entries: AuditEntry[], targetType: string | undefined): AuditEntry[] {
  if (!targetType || !(TARGET_TYPES as readonly string[]).includes(targetType)) return entries;
  return entries.filter((e) => e.targetType === targetType);
}

export const AUDIT_CSV_COLUMNS = ['date', 'action', 'acteur', 'cible_type', 'cible', 'detail'];

export function auditCsv(entries: AuditEntry[]): string {
  return toCsv(
    AUDIT_CSV_COLUMNS,
    entries.map((e) => ({ date: e.createdAt, action: e.action, acteur: e.actorId, cible_type: e.targetType, cible: e.targetId, detail: e.metadata })),
  );
}
