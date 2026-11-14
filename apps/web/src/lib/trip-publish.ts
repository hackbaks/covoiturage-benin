import { toWallClock } from './datetime';
import type { NewRecurring } from './endpoints';
import type { NewTripV2 } from './endpoints-features';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Trajet régulier : l'API n'accepte ni brouillon, ni préférences, ni étapes. L'heure est celle du
 * Bénin (UTC+1), indépendante du fuseau du navigateur (même règle que le mobile).
 */
export function toRecurring(built: NewTripV2, weekdays: number[]): NewRecurring {
  const { departureAt, draft: _d, preferences: _p, waypoints: _w, ...rest } = built;
  const wall = toWallClock(departureAt).time;
  return { ...rest, weekdays, departureTime: `${pad(wall.getHours())}:${pad(wall.getMinutes())}` } as NewRecurring;
}
