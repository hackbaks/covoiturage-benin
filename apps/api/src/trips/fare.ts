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

/** Borne purement technique (entier 32 bits de la base, marge pour prix × places) : ce n'est pas un plafond tarifaire. */
export const MAX_FARE_XOF = 100_000_000;

/** Un montant entier de FCFA, positif ou nul (un trajet gratuit est autorisé), dans la borne technique. */
export function validateFare(chosen: number): string | null {
  if (!Number.isInteger(chosen) || chosen < 0) return 'Le prix doit être un nombre entier de FCFA, positif ou nul';
  if (chosen > MAX_FARE_XOF) return 'Prix trop élevé : le montant dépasse la limite technique de 100 000 000 FCFA';
  return null;
}
