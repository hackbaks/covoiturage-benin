import { Prisma } from '@prisma/client';

export type SearchSort = 'relevance' | 'price' | 'time';

/** Filtres facultatifs de la recherche (spec 7.4) ; tous sont combinés par « et ». */
export interface SearchFilters {
  minFareXof?: number;
  maxFareXof?: number;
  /** Note moyenne minimale du conducteur ; un conducteur sans évaluation est exclu quand ce filtre est actif. */
  minRating?: number;
  vehicleBrand?: string;
  vehicleColor?: string;
  /** Conducteurs dont l'identité est vérifiée. */
  verifiedOnly?: boolean;
  /** Mode de réservation : AUTOMATIC (confirmation immédiate) ou MANUAL (le conducteur décide). */
  bookingMode?: 'AUTOMATIC' | 'MANUAL';
  /** Heure d'arrivée estimée au plus tard (distance de l'itinéraire / vitesse moyenne). */
  arriveBefore?: Date;
  sort?: SearchSort;
}

/** Vitesse moyenne retenue pour estimer l'heure d'arrivée : 30 km/h, comme pour l'estimation du détour. */
export const ARRIVAL_SPEED_M_PER_MIN = 500;

const iso = (d: Date) => d.toISOString();

/**
 * Conditions SQL des filtres, sur les alias `t` (Trip), `v` (Vehicle) et `u` (User).
 * Toutes les valeurs sont des paramètres liés : aucune concaténation de texte utilisateur.
 */
export function filterSql(f: SearchFilters): Prisma.Sql {
  const parts: Prisma.Sql[] = [];
  if (f.minFareXof !== undefined) parts.push(Prisma.sql`AND t."fareXof" >= ${f.minFareXof}`);
  if (f.maxFareXof !== undefined) parts.push(Prisma.sql`AND t."fareXof" <= ${f.maxFareXof}`);
  if (f.vehicleBrand) parts.push(Prisma.sql`AND lower(v.brand) = lower(${f.vehicleBrand})`);
  if (f.vehicleColor) parts.push(Prisma.sql`AND lower(v.color) = lower(${f.vehicleColor})`);
  if (f.verifiedOnly) parts.push(Prisma.sql`AND u."identityStatus" = 'VERIFIED'`);
  if (f.bookingMode) parts.push(Prisma.sql`AND t."bookingMode" = ${f.bookingMode}::"BookingMode"`);
  if (f.arriveBefore) {
    parts.push(Prisma.sql`AND (t."departureAt" + (
      ST_Length(COALESCE(t.route, ST_MakeLine(t.origin::geometry, t.destination::geometry)::geography)) / ${ARRIVAL_SPEED_M_PER_MIN}::float8
    ) * interval '1 minute') <= (${iso(f.arriveBefore)}::timestamptz AT TIME ZONE 'UTC')`);
  }
  return parts.length ? Prisma.join(parts, ' ') : Prisma.sql``;
}

/** Prix par passager et total pour le nombre de passagers recherché (la commission est ajoutée ailleurs). */
export function pricing(fareXof: number | null, seats: number) {
  return { farePerPassengerXof: fareXof, totalFareXof: fareXof === null ? null : fareXof * seats };
}

interface Sortable {
  score: number;
  departureAt: Date;
  fareXof: number | null;
  driver: { rating: number | null };
}

/** Filtre de note (nécessite la moyenne calculée) puis tri ; renvoie une nouvelle liste. */
export function applyPostFilters<T extends Sortable>(results: readonly T[], f: SearchFilters): T[] {
  const kept = f.minRating === undefined ? [...results] : results.filter((r) => r.driver.rating !== null && r.driver.rating >= f.minRating!);
  const time = (r: T) => new Date(r.departureAt).getTime();
  switch (f.sort) {
    case 'price':
      // Prix croissant ; les trajets sans prix en dernier ; à égalité, meilleur score.
      return kept.sort((a, b) => (a.fareXof ?? Infinity) - (b.fareXof ?? Infinity) || b.score - a.score);
    case 'time':
      return kept.sort((a, b) => time(a) - time(b) || b.score - a.score);
    default:
      return kept; // déjà classé par pertinence
  }
}
