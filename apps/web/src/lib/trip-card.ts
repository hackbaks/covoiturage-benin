import type { SearchResult } from './api-types';

/** Rafraîchissement des places restantes (identique au mobile). */
export const LIVE_REFRESH_MS = 20_000;

/** Prix affiché : total pour les places demandées (jamais « gratuit » inventé : 0 FCFA est un vrai prix). */
export function totalFor(r: Pick<SearchResult, 'fareXof' | 'totalFareXof' | 'seatsRequested'>): number | null {
  if (r.totalFareXof !== undefined && r.totalFareXof !== null) return r.totalFareXof;
  return r.fareXof === null ? null : r.fareXof * (r.seatsRequested ?? 1);
}

/** Places affichées : la valeur en direct si on l'a, sinon celle du résultat de recherche. */
export function liveSeats(live: { seatsAvailable: number; bookable: boolean } | undefined, fallback: number): { seats: number; bookable: boolean } {
  return live ? { seats: live.seatsAvailable, bookable: live.bookable } : { seats: fallback, bookable: fallback > 0 };
}

export const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);
