import { haversineM } from '../maps/geo';

export interface LatLngLike {
  lat: number;
  lng: number;
}

export interface CorridorCity extends LatLngLike {
  active: boolean;
}

export interface CorridorLike {
  id: string;
  active: boolean;
  displayOrder: number;
  origin: CorridorCity;
  destination: CorridorCity;
}

export interface CorridorMatch {
  id: string;
  /** Somme des deux écarts (m) : plus elle est petite, plus le trajet colle au corridor. */
  gapM: number;
}

/** Vrai si le départ et l'arrivée tombent chacun dans le rayon de leur ville. */
export function fitsCorridor(c: CorridorLike, origin: LatLngLike, destination: LatLngLike, radiusM: number): CorridorMatch | null {
  const a = haversineM(origin, c.origin);
  const b = haversineM(destination, c.destination);
  return a <= radiusM && b <= radiusM ? { id: c.id, gapM: a + b } : null;
}

/**
 * Corridor ouvert (corridor et deux villes actifs) qui correspond le mieux au trajet. En cas d'égalité,
 * l'ordre d'affichage départage, puis l'identifiant pour que le résultat soit stable.
 */
export function matchCorridor(corridors: readonly CorridorLike[], origin: LatLngLike, destination: LatLngLike, radiusM: number): CorridorMatch | null {
  let best: { m: CorridorMatch; order: number } | null = null;
  for (const c of corridors) {
    if (!c.active || !c.origin.active || !c.destination.active) continue;
    const m = fitsCorridor(c, origin, destination, radiusM);
    if (!m) continue;
    if (!best || m.gapM < best.m.gapM || (m.gapM === best.m.gapM && (c.displayOrder < best.order || (c.displayOrder === best.order && c.id < best.m.id)))) {
      best = { m, order: c.displayOrder };
    }
  }
  return best?.m ?? null;
}

export type CorridorVerdict = { ok: true; corridorId: string | null } | { ok: false; reason: string };

/**
 * Décision de rattachement d'un trajet :
 * - corridor demandé : il doit être ouvert et le trajet doit en respecter les deux extrémités ;
 * - sinon détection automatique ;
 * - corridor obligatoire dans ce pays : aucun corridor ouvert correspondant = refus explicite.
 */
export function decideCorridor(input: {
  requestedId?: string | null;
  corridors: readonly CorridorLike[];
  origin: LatLngLike;
  destination: LatLngLike;
  radiusM: number;
  required: boolean;
}): CorridorVerdict {
  if (input.requestedId) {
    const c = input.corridors.find((x) => x.id === input.requestedId);
    if (!c) return { ok: false, reason: 'Corridor introuvable dans votre pays' };
    if (!c.active || !c.origin.active || !c.destination.active) return { ok: false, reason: "Ce corridor n'est pas ouvert" };
    if (!fitsCorridor(c, input.origin, input.destination, input.radiusM)) {
      return { ok: false, reason: "Le départ et l'arrivée du trajet ne correspondent pas à ce corridor" };
    }
    return { ok: true, corridorId: c.id };
  }
  const found = matchCorridor(input.corridors, input.origin, input.destination, input.radiusM);
  if (found) return { ok: true, corridorId: found.id };
  if (input.required) return { ok: false, reason: "Ce trajet ne suit aucun corridor ouvert : la publication n'est pas encore possible sur cet axe" };
  return { ok: true, corridorId: null };
}
