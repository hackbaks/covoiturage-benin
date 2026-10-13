/**
 * Prix des trajets. Le conducteur fixe librement le prix par passager : aucun minimum, aucun maximum,
 * aucun plafond (spécification 1.1). Le montant recommandé n'est qu'une aide à la saisie, jamais une contrainte.
 */
export interface FareSettings {
  perKmXof: number;
  minXof: number;
  maxXof: number;
  /** Conservé pour la compatibilité des paramètres enregistrés ; n'est plus appliqué comme plafond. */
  capMultiplier: number;
}

export const DEFAULT_FARE_SETTINGS: FareSettings = { perKmXof: 50, minXof: 300, maxXof: 5000, capMultiplier: 1 };

const roundTo50 = (x: number) => Math.round(x / 50) * 50;

/** Aide facultative et non bloquante : montant indicatif d'après la distance. */
export function suggestFare(distanceM: number, s: FareSettings = DEFAULT_FARE_SETTINGS): number {
  const raw = (distanceM / 1000) * s.perKmXof;
  return Math.min(s.maxXof, Math.max(s.minXof, roundTo50(raw)));
}

/** Seule règle : un montant entier de FCFA, positif ou nul (un trajet gratuit est autorisé). */
export function validateFare(chosen: number): string | null {
  if (!Number.isInteger(chosen) || chosen < 0) return 'Le prix doit être un nombre entier de FCFA, positif ou nul';
  return null;
}
