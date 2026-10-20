/**
 * Prix des trajets. Le conducteur fixe le prix par passager : aucun minimum, un entier de FCFA positif ou nul
 * (spécification 1.1). Le montant recommandé n'est qu'une aide à la saisie, jamais une contrainte.
 *
 * Seul garde-fou possible : un PLAFOND, configurable par pays et par corridor, INACTIF par défaut (`FareCap`,
 * cahier des charges 1.2 et 9.3 : la contribution correspond à un partage de frais). Tant qu'il n'est pas
 * activé et paramétré, le prix reste libre.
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


// ------------------------------------------------------------------ plafond

/** Réglage de pays `fare.cap`. */
export interface FareCapSettings {
  /** Interrupteur général : faux = prix libre. */
  enabled: boolean;
  /** Prix maximal par kilomètre parcouru (entier). Vide = pas de plafond au kilomètre. */
  perKmXof: number | null;
  /** Marge au-dessus du plafond au kilomètre (carburant, péages, détours), en pourcentage. */
  marginPct: number;
}

/** Aucun plafond tant que l'administration n'a rien configuré. */
export const DEFAULT_FARE_CAP: FareCapSettings = { enabled: false, perKmXof: null, marginPct: 0 };

/** Coefficient route / vol d'oiseau quand seul le tracé direct est connu. */
export const ROAD_FACTOR = 1.3;

/**
 * Plafond applicable à un trajet (prix maximal par place), ou `null` s'il n'y en a pas.
 * Le plafond propre au corridor, plus précis, prime sur le plafond au kilomètre du pays.
 */
export function fareCapXof(cfg: FareCapSettings, corridorMaxXof: number | null | undefined, distanceM: number): number | null {
  if (!cfg.enabled) return null;
  if (corridorMaxXof !== null && corridorMaxXof !== undefined) return corridorMaxXof;
  if (cfg.perKmXof === null || cfg.perKmXof === undefined) return null;
  const km = Math.max(0, distanceM) / 1000;
  return Math.floor(km * cfg.perKmXof * (1 + cfg.marginPct / 100));
}

/** Message d'erreur (français) si le prix dépasse le plafond, sinon `null`. Un trajet gratuit passe toujours. */
export function validateFareCap(chosen: number, cap: number | null): string | null {
  if (cap === null || chosen <= cap) return null;
  return `Le prix par place ne peut pas dépasser ${cap} FCFA sur ce trajet (partage de frais)`;
}
