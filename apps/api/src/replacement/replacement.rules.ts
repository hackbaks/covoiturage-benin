import { DEFAULT_TIMEZONE, endOfLocalDay, sameLocalDay } from '../common/timezone';
import { Adjustment, planAdjustment } from '../payments/adjustments';
import { Amounts } from '../payments/money';

/** Nombre maximal de propositions faites à un passager (spécification 10.3 : 1 à 3). */
export const MAX_OFFERS = 3;
const HOUR_MS = 3_600_000;

/** Fin de la journée locale (fuseau du pays, Bénin par défaut) qui contient `d`, exprimée en instant UTC. */
export function endOfBeninDay(d: Date, timeZone: string = DEFAULT_TIMEZONE): Date {
  return endOfLocalDay(d, timeZone);
}

/** Même date locale : les deux instants tombent le même jour dans le fuseau du pays. */
export function sameBeninDay(a: Date, b: Date, timeZone: string = DEFAULT_TIMEZONE): boolean {
  return sameLocalDay(a, b, timeZone);
}

export interface SearchWindow {
  /** Milieu de la plage et demi-durée en minutes, au format attendu par la recherche. */
  departAt: Date;
  windowMin: number;
}

/**
 * Plage de départ des trajets de remplacement : le jour du trajet initial, jamais avant son heure de départ
 * (ni avant maintenant, un trajet déjà parti ne se réserve pas).
 */
export function searchWindow(initialDeparture: Date, now: Date, timeZone: string = DEFAULT_TIMEZONE): SearchWindow | null {
  const from = new Date(Math.max(initialDeparture.getTime(), now.getTime()));
  const to = endOfBeninDay(initialDeparture, timeZone);
  const span = to.getTime() - from.getTime();
  if (span <= 0) return null;
  return { departAt: new Date(from.getTime() + span / 2), windowMin: Math.max(1, Math.ceil(span / 2 / 60_000)) };
}

export function offerExpiry(now: Date, hours: number, initialDeparture: Date): Date {
  return new Date(Math.min(now.getTime() + hours * HOUR_MS, initialDeparture.getTime() + 24 * HOUR_MS));
}

export interface Candidate {
  tripId: string;
  departureAt: Date | string;
  seatsAvailable: number;
  fareXof: number | null;
}

/**
 * Filtre les résultats de recherche : autre trajet, même date, départ à partir de l'heure initiale, places suffisantes,
 * et, quand la réservation d'origine était gratuite, uniquement des trajets gratuits (aucun prélèvement sans consentement).
 */
export function selectCandidates<T extends Candidate>(
  results: T[],
  ctx: { originalTripId: string; originalDeparture: Date; seats: number; excludeTripIds: Set<string>; freeOnly: boolean; timeZone?: string },
): T[] {
  return results
    .filter((r) => r.tripId !== ctx.originalTripId && !ctx.excludeTripIds.has(r.tripId))
    .filter((r) => {
      const dep = new Date(r.departureAt);
      return dep.getTime() >= ctx.originalDeparture.getTime() && sameBeninDay(dep, ctx.originalDeparture, ctx.timeZone);
    })
    .filter((r) => r.seatsAvailable >= ctx.seats)
    .filter((r) => !ctx.freeOnly || (r.fareXof ?? 0) === 0)
    .slice(0, MAX_OFFERS);
}

export type TransferPlan =
  | { kind: 'FREE' }
  | { kind: 'REFUND_ALL' }
  | { kind: 'MOVE'; adjustment: Adjustment }
  | { kind: 'NOT_ALLOWED'; reason: string };

/**
 * Sort du paiement lors d'un transfert : trajet gratuit des deux côtés, paiement déplacé tel quel, avec remboursement de la
 * différence, avec complément (consentement requis), ou remboursement intégral si le nouveau trajet est gratuit.
 */
export function planTransfer(current: Amounts | null, target: Amounts | null): TransferPlan {
  if (!current && !target) return { kind: 'FREE' };
  if (!current && target) return { kind: 'NOT_ALLOWED', reason: 'Ce trajet est payant alors que votre réservation d’origine était gratuite : réservez-le normalement' };
  if (current && !target) return { kind: 'REFUND_ALL' };
  return { kind: 'MOVE', adjustment: planAdjustment(current!, target!) };
}
