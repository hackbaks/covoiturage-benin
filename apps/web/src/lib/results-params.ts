import type { LatLng } from './api-types';
import type { SavedSearch } from './api-types';
import { nextSlot } from './datetime';
import type { PlaceValue } from './places';

/** Recherche portée par l'adresse de la page de résultats (mêmes noms que le mobile : oLabel, oLat, oLng, dLabel, dLat, dLng, at, seats). */
export interface ResultsInput {
  oLabel: string;
  origin: LatLng;
  dLabel: string;
  destination: LatLng;
  departAt: Date;
  seats: number;
}

export const MAX_SEATS = 4;

export function resultsQuery(p: { origin: PlaceValue; destination: PlaceValue; departAt: Date; seats: number }): URLSearchParams {
  return new URLSearchParams({
    oLabel: p.origin.label, oLat: String(p.origin.location.lat), oLng: String(p.origin.location.lng),
    dLabel: p.destination.label, dLat: String(p.destination.location.lat), dLng: String(p.destination.location.lng),
    at: p.departAt.toISOString(), seats: String(p.seats),
  });
}

const num = (v: string | undefined): number | null => {
  if (v === undefined || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Lit l'adresse d'une page de résultats ; `null` si elle est incomplète ou falsifiée (coordonnées hors du globe, date invalide). */
export function parseResultsQuery(q: Record<string, string | undefined>): ResultsInput | null {
  const oLat = num(q.oLat), oLng = num(q.oLng), dLat = num(q.dLat), dLng = num(q.dLng);
  if (oLat === null || oLng === null || dLat === null || dLng === null) return null;
  if (Math.abs(oLat) > 90 || Math.abs(dLat) > 90 || Math.abs(oLng) > 180 || Math.abs(dLng) > 180) return null;
  const departAt = new Date(q.at ?? '');
  if (Number.isNaN(departAt.getTime())) return null;
  const seats = Math.min(MAX_SEATS, Math.max(1, Math.trunc(num(q.seats) ?? 1)));
  return { oLabel: (q.oLabel ?? '').slice(0, 120) || 'Départ', origin: { lat: oLat, lng: oLng }, dLabel: (q.dLabel ?? '').slice(0, 120) || 'Arrivée', destination: { lat: dLat, lng: dLng }, departAt, seats };
}

/** Une recherche sauvegardée sans date (ou périmée) est rejouée pour le prochain créneau. */
export function replayQuery(s: SavedSearch, now = new Date()): URLSearchParams {
  const c = s.criteria;
  const at = c.departAt && new Date(c.departAt).getTime() > now.getTime() ? c.departAt : nextSlot(now, 60).toISOString();
  return new URLSearchParams({
    oLabel: c.originLabel ?? 'Départ', oLat: String(c.origin.lat), oLng: String(c.origin.lng),
    dLabel: c.destinationLabel ?? 'Arrivée', dLat: String(c.destination.lat), dLng: String(c.destination.lng),
    at, seats: String(c.seats),
  });
}
