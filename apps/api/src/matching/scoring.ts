/**
 * Score de compatibilité explicable entre une recherche de passager et un trajet publié.
 * Fonctions pures : aucune dépendance base de données, entièrement testables.
 *
 * Les contraintes bloquantes (places, direction, distance à pied, fenêtre horaire, détour)
 * sont des FILTRES : un bon score ne compense jamais une contrainte non respectée.
 */

export const WEIGHTS = { proximity: 0.25, itinerary: 0.25, time: 0.2, detour: 0.15, seats: 0.1, reliability: 0.05 } as const;

/** Vitesse moyenne et coefficient route/vol d'oiseau utilisés pour estimer un détour sans appel cartographique. */
const AVG_SPEED_M_PER_MIN = 500; // 30 km/h
const ROAD_FACTOR = 1.4;

export interface SearchQuery {
  desiredAt: Date;
  windowMin: number;
  seats: number;
  maxWalkM: number;
  /** Distance à vol d'oiseau entre le départ et la destination du passager. */
  directDistanceM: number;
}

export interface Candidate {
  tripId: string;
  departureAt: Date;
  seatsAvailable: number;
  maxDetourMin: number;
  /** Distance entre le point de départ du passager et l'itinéraire du conducteur. */
  distOriginM: number;
  distDestM: number;
  /** Position (0..1) des points du passager le long de l'itinéraire. */
  fracOrigin: number;
  fracDest: number;
  routeLengthM: number;
  /** Itinéraire réel (true) ou simple ligne départ→arrivée (false). */
  hasRoute: boolean;
  /** Note moyenne du conducteur sur 5, null si aucune évaluation. */
  driverRating: number | null;
  /** Part des réservations annulées par le conducteur (0..1). */
  driverCancelRate: number;
  /** Nombre d'évaluations reçues par le conducteur (0 si inconnu). */
  driverRatingCount?: number;
}

/** Un conducteur très mal noté (assez d'avis pour être significatif) est déprioritisé, jamais masqué. */
export interface RankingPolicy {
  lowRatingThreshold: number;
  minCountForRanking: number;
}
export const DEFAULT_RANKING_POLICY: RankingPolicy = { lowRatingThreshold: 3, minCountForRanking: 5 };
export const LOW_RATING_FACTOR = 0.6;

export function reputationMultiplier(rating: number | null, count: number, policy: RankingPolicy): number {
  return rating !== null && count >= policy.minCountForRanking && rating < policy.lowRatingThreshold ? LOW_RATING_FACTOR : 1;
}

export interface Factor {
  code: 'proximity' | 'itinerary' | 'time' | 'detour' | 'seats' | 'reliability' | 'reputation';
  value: number; // 0..1
  label: string;
}

export interface ScoredCandidate {
  tripId: string;
  score: number; // 0..100 — compatibilité, PAS une probabilité de réussite
  detourMin: number;
  factors: Factor[];
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function estimateDetourMin(distOriginM: number, distDestM: number): number {
  return Math.round(((distOriginM + distDestM) * 2 * ROAD_FACTOR) / AVG_SPEED_M_PER_MIN);
}

/** Retourne la raison du rejet, ou null si le trajet est éligible. */
export function rejectionReason(c: Candidate, q: SearchQuery): string | null {
  if (c.seatsAvailable < q.seats) return 'places insuffisantes';
  if (c.distOriginM > q.maxWalkM || c.distDestM > q.maxWalkM) return 'trop éloigné du trajet';
  if (c.fracOrigin >= c.fracDest) return 'sens de circulation incompatible';
  if (Math.abs(c.departureAt.getTime() - q.desiredAt.getTime()) > q.windowMin * 60_000) return 'hors de la plage horaire';
  if (estimateDetourMin(c.distOriginM, c.distDestM) > c.maxDetourMin) return 'détour trop important';
  return null;
}

const meters = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m / 10) * 10} m`);

export function scoreCandidate(c: Candidate, q: SearchQuery, policy: RankingPolicy = DEFAULT_RANKING_POLICY): ScoredCandidate {
  const detourMin = estimateDetourMin(c.distOriginM, c.distDestM);

  const proximity = clamp01(1 - (c.distOriginM + c.distDestM) / (2 * q.maxWalkM));

  // Chevauchement réel : part du déplacement du passager couverte par l'itinéraire du conducteur.
  const sharedM = (c.fracDest - c.fracOrigin) * c.routeLengthM;
  const itinerary = clamp01(q.directDistanceM > 0 ? sharedM / q.directDistanceM : 1);

  const gapMin = Math.abs(c.departureAt.getTime() - q.desiredAt.getTime()) / 60_000;
  const time = clamp01(1 - gapMin / q.windowMin);

  const detour = c.maxDetourMin > 0 ? clamp01(1 - detourMin / c.maxDetourMin) : detourMin === 0 ? 1 : 0;

  const seats = c.seatsAvailable > q.seats ? 1 : 0.7;

  // Sans évaluation, la fiabilité est neutre (0,7) : un nouveau conducteur n'est pas pénalisé lourdement.
  const base = c.driverRating === null ? 0.7 : clamp01(c.driverRating / 5);
  const reliability = clamp01(base * (1 - 0.5 * clamp01(c.driverCancelRate)));

  const multiplier = reputationMultiplier(c.driverRating, c.driverRatingCount ?? 0, policy);
  const score = Math.round(
    100 * multiplier *
      (WEIGHTS.proximity * proximity +
        WEIGHTS.itinerary * itinerary +
        WEIGHTS.time * time +
        WEIGHTS.detour * detour +
        WEIGHTS.seats * seats +
        WEIGHTS.reliability * reliability),
  );

  const when = c.departureAt.getTime() - q.desiredAt.getTime();
  const gapLabel =
    Math.abs(gapMin) < 1
      ? "Départ à l'heure souhaitée"
      : `Départ ${Math.round(gapMin)} min ${when < 0 ? 'avant' : 'après'} l'heure souhaitée`;

  const factors: Factor[] = [
    { code: 'proximity', value: proximity, label: `Prise en charge à ${meters(c.distOriginM)}, dépose à ${meters(c.distDestM)} de votre trajet` },
    {
      code: 'itinerary',
      value: itinerary,
      label: c.hasRoute
        ? `${Math.round(itinerary * 100)} % de votre trajet sur l'itinéraire du conducteur`
        : "Itinéraire estimé en ligne directe, à confirmer avec le conducteur",
    },
    { code: 'time', value: time, label: gapLabel },
    { code: 'detour', value: detour, label: `Détour estimé pour le conducteur : ${detourMin} min` },
    { code: 'seats', value: seats, label: `${c.seatsAvailable} place${c.seatsAvailable > 1 ? 's' : ''} disponible${c.seatsAvailable > 1 ? 's' : ''}` },
    {
      code: 'reliability',
      value: reliability,
      label: c.driverRating === null ? 'Nouveau conducteur, pas encore évalué' : `Note du conducteur : ${c.driverRating.toFixed(1).replace('.', ',')}/5`,
    },
  ];
  if (multiplier < 1) {
    factors.push({
      code: 'reputation',
      value: multiplier,
      label: `Classement abaissé : note moyenne inférieure à ${String(policy.lowRatingThreshold).replace('.', ',')}/5 sur ${c.driverRatingCount} avis`,
    });
  }
  return { tripId: c.tripId, score, detourMin, factors };
}

/** Filtre puis classe : score décroissant, puis heure de départ la plus proche. */
export function rankCandidates(candidates: Candidate[], q: SearchQuery, policy: RankingPolicy = DEFAULT_RANKING_POLICY) {
  const byId = new Map(candidates.map((c) => [c.tripId, c]));
  return candidates
    .filter((c) => rejectionReason(c, q) === null)
    .map((c) => scoreCandidate(c, q, policy))
    .sort(
      (a, b) =>
        b.score - a.score ||
        Math.abs(byId.get(a.tripId)!.departureAt.getTime() - q.desiredAt.getTime()) -
          Math.abs(byId.get(b.tripId)!.departureAt.getTime() - q.desiredAt.getTime()),
    );
}
