import type { LatLng, PlaceHint, PlaceSuggestion } from './api-types';
import { mergePlaceSuggestions } from './search';

export interface PlaceValue {
  label: string;
  location: LatLng;
}

export const MIN_QUERY_LENGTH = 2;
export const MAX_SUGGESTIONS = 6;
export const SUGGESTION_DELAY_MS = 350;

/**
 * Suggestions de lieux : points de rendez-vous et lieux fréquents d'abord, puis l'autocomplétion cartographique ;
 * la panne de l'une n'empêche pas l'autre (la clé de cartographie ne quitte jamais le serveur).
 */
export async function loadSuggestions(
  text: string,
  autocomplete: (q: string) => Promise<PlaceSuggestion[]>,
  hints: (q: string) => Promise<PlaceHint[]>,
): Promise<PlaceSuggestion[]> {
  const q = text.trim();
  if (q.length < MIN_QUERY_LENGTH) return [];
  const [maps, near] = await Promise.all([autocomplete(q).catch(() => []), hints(q).catch(() => [])]);
  return mergePlaceSuggestions(maps, near).slice(0, MAX_SUGGESTIONS);
}

export type PositionResult = { ok: true; position: LatLng } | { ok: false; error: string };

/** Position de l'appareil, avec les mêmes messages que le mobile. */
export function currentPosition(geo: Pick<Geolocation, 'getCurrentPosition'> | undefined): Promise<PositionResult> {
  return new Promise((resolve) => {
    if (!geo) return resolve({ ok: false, error: 'Position indisponible. Saisis un lieu à la place.' });
    geo.getCurrentPosition(
      (p) => resolve({ ok: true, position: { lat: p.coords.latitude, lng: p.coords.longitude } }),
      (e) => resolve({ ok: false, error: e.code === 1 ? 'Autorise la localisation dans les réglages pour utiliser ta position.' : 'Position indisponible. Saisis un lieu à la place.' }),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  });
}
