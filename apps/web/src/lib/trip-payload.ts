/*
 * Copie de apps/mobile/src/trips/payload.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
import type { NewTripV2, TripUpdate } from './endpoints-features';
import type { TripPreferences } from './api-types';
import { parseXof } from './input';
import type { PlaceValue } from './places';

const MIN_LEAD_MS = 5 * 60_000;
const MAX_LEAD_MS = 90 * 86_400_000;

export interface TripFormState {
  origin: PlaceValue | null;
  destination: PlaceValue | null;
  departureAt: Date;
  vehicle: { id: string; seats: number } | undefined;
  seats: number;
  detour: number;
  /** Prix saisi : texte libre, « 0 » = gratuit. */
  fare: string;
  notes: string;
  preferences: TripPreferences;
  waypoints: PlaceValue[];
  declared: boolean;
  /** Trajet régulier (chaque semaine) : seule la création le permet. */
  regular?: boolean;
  weekdays?: number[];
}

export type Built<T> = { ok: true; value: T } | { ok: false; error: string };

const FARE_ERROR = 'Prix invalide : saisis un montant entier en FCFA (0 pour un trajet gratuit).';

/** Prix saisi → FCFA entier ≥ 0, `undefined` si vide, `null` si invalide. Aucun plafond. */
export function parseFare(input: string): number | undefined | null {
  if (!input.trim()) return undefined;
  return parseXof(input);
}

function checkDeparture(at: Date, now: Date): string | null {
  const lead = at.getTime() - now.getTime();
  if (lead < MIN_LEAD_MS) return 'Le départ doit être dans le futur (5 minutes minimum).';
  if (lead > MAX_LEAD_MS) return 'Le départ ne peut pas dépasser 90 jours.';
  return null;
}

/** Charge utile de création : brouillon (validations souples) ou publication (validations complètes). */
export function buildNewTrip(s: TripFormState, draft: boolean, now: Date = new Date()): Built<NewTripV2> {
  if (!s.vehicle) return { ok: false, error: 'Ajoute d’abord un véhicule.' };
  if (!s.origin || !s.destination) return { ok: false, error: 'Choisis le départ et la destination dans les suggestions.' };
  if (s.regular && !(s.weekdays?.length)) return { ok: false, error: 'Choisis au moins un jour.' };
  if (!s.declared) return { ok: false, error: 'Confirme que tu faisais déjà ce trajet.' };
  const fare = parseFare(s.fare);
  if (fare === null) return { ok: false, error: FARE_ERROR };
  if (!draft) {
    if (fare === undefined) return { ok: false, error: 'Indique le prix par passager (0 pour un trajet gratuit).' };
    const lead = checkDeparture(s.departureAt, now);
    if (lead) return { ok: false, error: lead };
  }
  return {
    ok: true,
    value: {
      originLabel: s.origin.label,
      destinationLabel: s.destination.label,
      origin: s.origin.location,
      destination: s.destination.location,
      departureAt: s.departureAt,
      seats: Math.min(s.seats, s.vehicle.seats),
      vehicleId: s.vehicle.id,
      maxDetourMin: s.detour,
      fareXof: fare,
      notes: s.notes.trim() || undefined,
      draft: draft || undefined,
      preferences: Object.keys(s.preferences).length ? s.preferences : undefined,
      waypoints: s.waypoints.length ? s.waypoints.map((w) => ({ label: w.label, lat: w.location.lat, lng: w.location.lng })) : undefined,
    },
  };
}

/** Modification d'un trajet existant : le prix reste libre, l'itinéraire n'est pas modifiable. */
export function buildTripUpdate(
  s: Pick<TripFormState, 'departureAt' | 'seats' | 'detour' | 'fare' | 'notes' | 'preferences'>,
  isDraft: boolean,
  now: Date = new Date(),
): Built<TripUpdate> {
  const fare = parseFare(s.fare);
  if (fare === null) return { ok: false, error: FARE_ERROR };
  if (!isDraft) {
    const lead = checkDeparture(s.departureAt, now);
    if (lead) return { ok: false, error: lead };
  }
  return { ok: true, value: { departureAt: s.departureAt, seats: s.seats, maxDetourMin: s.detour, fareXof: fare, notes: s.notes.trim(), preferences: s.preferences } };
}
