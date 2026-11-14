/*
 * Copie de apps/mobile/src/lib/search.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
import type { PlaceHint, PlaceSuggestion, SavedSearch } from './api-types';
import { parseXof } from './input';

export type SortKey = 'relevance' | 'price' | 'time';

/** Filtres saisis à l'écran (textes) ; convertis en paramètres d'API par `toFilterParams`. */
export interface FilterDraft {
  minFare: string;
  maxFare: string;
  minRating: number | null;
  vehicleBrand: string;
  vehicleColor: string;
  verifiedOnly: boolean;
  arriveBefore: string;
  sort: SortKey;
}

export const EMPTY_FILTERS: FilterDraft = { minFare: '', maxFare: '', minRating: null, vehicleBrand: '', vehicleColor: '', verifiedOnly: false, arriveBefore: '', sort: 'relevance' };

/** « 08:30 » → minutes depuis minuit, ou null. */
export function parseHm(input: string): number | null {
  const m = /^([01]?\d|2[0-3])[:hH]([0-5]\d)$/.exec(input.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Heure du Bénin (UTC+1) « HH:mm » le jour du départ → instant ISO. */
export function arriveBeforeIso(hm: string, departAt: Date): string | undefined {
  const minutes = parseHm(hm);
  if (minutes === null) return undefined;
  const local = new Date(departAt.getTime() + 3_600_000);
  const day = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(day + minutes * 60_000 - 3_600_000).toISOString();
}

export interface FilterParams {
  minFareXof?: number;
  maxFareXof?: number;
  minRating?: number;
  vehicleBrand?: string;
  vehicleColor?: string;
  verifiedOnly?: boolean;
  arriveBefore?: Date;
  sort?: SortKey;
}

/** Erreur lisible d'un filtre mal saisi, ou null. */
export function filterError(d: FilterDraft): string | null {
  if (d.minFare.trim() && parseXof(d.minFare) === null) return 'Prix minimal invalide.';
  if (d.maxFare.trim() && parseXof(d.maxFare) === null) return 'Prix maximal invalide.';
  if (d.minFare.trim() && d.maxFare.trim() && (parseXof(d.minFare) ?? 0) > (parseXof(d.maxFare) ?? 0)) return 'Le prix minimal dépasse le prix maximal.';
  if (d.arriveBefore.trim() && parseHm(d.arriveBefore) === null) return 'Heure d’arrivée invalide. Exemple : 08:30';
  return null;
}

export function toFilterParams(d: FilterDraft, departAt: Date): FilterParams {
  const out: FilterParams = {};
  const min = d.minFare.trim() ? parseXof(d.minFare) : null;
  const max = d.maxFare.trim() ? parseXof(d.maxFare) : null;
  if (min !== null) out.minFareXof = min;
  if (max !== null) out.maxFareXof = max;
  if (d.minRating) out.minRating = d.minRating;
  if (d.vehicleBrand.trim()) out.vehicleBrand = d.vehicleBrand.trim();
  if (d.vehicleColor.trim()) out.vehicleColor = d.vehicleColor.trim();
  if (d.verifiedOnly) out.verifiedOnly = true;
  const iso = d.arriveBefore.trim() ? arriveBeforeIso(d.arriveBefore, departAt) : undefined;
  if (iso) out.arriveBefore = new Date(iso);
  if (d.sort !== 'relevance') out.sort = d.sort;
  return out;
}

export function activeFilterCount(d: FilterDraft): number {
  return [d.minFare.trim(), d.maxFare.trim(), d.minRating, d.vehicleBrand.trim(), d.vehicleColor.trim(), d.verifiedOnly, d.arriveBefore.trim()].filter(Boolean).length;
}

/** Filtres enregistrés avec une recherche sauvegardée (valeurs déjà converties). */
export function savedFilters(p: FilterParams): Record<string, unknown> {
  const { arriveBefore: _ignored, ...rest } = p;
  return rest;
}

/** Fusionne les suggestions de lieux de l'API cartographique et celles des trajets (points de rendez-vous, lieux fréquents). */
export function mergePlaceSuggestions(maps: PlaceSuggestion[], hints: PlaceHint[]): PlaceSuggestion[] {
  const seen = new Set<string>();
  const fromHints: PlaceSuggestion[] = hints.map((h) => ({ label: h.label, location: h.lat !== undefined && h.lng !== undefined ? { lat: h.lat, lng: h.lng } : undefined }));
  return [...fromHints, ...maps].filter((s) => {
    const key = s.label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function savedSearchTitle(s: SavedSearch): string {
  if (s.name) return s.name;
  const { originLabel, destinationLabel } = s.criteria;
  return originLabel && destinationLabel ? `${originLabel} → ${destinationLabel}` : 'Recherche sauvegardée';
}

/** Clé du cache où le détail du trajet retrouve le résultat de recherche (compatibilité explicable). */
export const searchHintKey = (tripId: string) => ['search-hint', tripId] as const;
