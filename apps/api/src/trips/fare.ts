/**
 * Participation aux frais. Les valeurs par défaut sont des PLACEHOLDERS : le barème réel doit être
 * fixé dans les paramètres (table `Setting`) après validation du cadre de partage de frais.
 */
export interface FareSettings {
  perKmXof: number;
  minXof: number;
  maxXof: number;
  /** Plafond du tarif choisi par le conducteur, en multiple du tarif recommandé. */
  capMultiplier: number;
}

export const DEFAULT_FARE_SETTINGS: FareSettings = { perKmXof: 50, minXof: 300, maxXof: 5000, capMultiplier: 1 };

const roundTo50 = (x: number) => Math.round(x / 50) * 50;

export function suggestFare(distanceM: number, s: FareSettings = DEFAULT_FARE_SETTINGS): number {
  const raw = (distanceM / 1000) * s.perKmXof;
  return Math.min(s.maxXof, Math.max(s.minXof, roundTo50(raw)));
}

/** Plafond appliqué au tarif choisi par le conducteur. */
export function fareCap(suggested: number, s: FareSettings = DEFAULT_FARE_SETTINGS): number {
  return Math.min(s.maxXof, Math.max(s.minXof, roundTo50(suggested * s.capMultiplier)));
}

export function validateFare(chosen: number, suggested: number, s: FareSettings = DEFAULT_FARE_SETTINGS): string | null {
  if (!Number.isInteger(chosen) || chosen < s.minXof) return `La participation minimale est de ${s.minXof} FCFA`;
  const cap = fareCap(suggested, s);
  if (chosen > cap) return `La participation maximale pour ce trajet est de ${cap} FCFA`;
  return null;
}
