import { Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { blurCoord, haversineM } from '../maps/geo';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { TRIP_VEHICLE_SELECT, presentTripVehicle } from '../vehicles/vehicle-presenter';
import { SettingsService } from '../settings/settings.service';
import { DEFAULT_RANKING_POLICY, Candidate, SearchQuery, rankCandidates } from './scoring';
import { SearchFilters, applyPostFilters, filterSql, pricing } from './search-filters';

export interface SearchParams extends SearchFilters {
  originLat: number;
  originLng: number;
  destLat: number;
  destLng: number;
  departAt: Date;
  windowMin: number;
  seats: number;
  maxWalkM: number;
  /** Rayons de tolérance propres au départ et à l'arrivée (par défaut `maxWalkM`). */
  originRadiusM?: number;
  destRadiusM?: number;
}

interface Row {
  tripId: string;
  driverId: string;
  departureAt: Date;
  seatsAvailable: number;
  maxDetourMin: number;
  fareXof: number | null;
  currencyCode: string;
  bookingMode: 'AUTOMATIC' | 'MANUAL';
  originLabel: string;
  destinationLabel: string;
  hasRoute: boolean;
  distOriginM: number;
  distDestM: number;
  fracOrigin: number;
  fracDest: number;
  routeLengthM: number;
  originLat: number;
  originLng: number;
  destinationLat: number;
  destinationLng: number;
}

const iso = (d: Date) => d.toISOString();

@Injectable()
export class MatchingService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly storage?: StorageService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  /** `log: false` pour les recherches automatiques (alertes) : seules les recherches des utilisateurs comptent. */
  async search(userId: string, p: SearchParams, opts: { log?: boolean } = {}) {
    const out = await this.run(userId, p);
    if (opts.log !== false) {
      // Journal anonyme (nombre de résultats seulement) : ne doit jamais faire échouer la recherche.
      void this.prisma.searchEvent.create({ data: { userId, resultCount: out.results.length } }).catch(() => undefined);
    }
    return out;
  }

  private async run(userId: string, p: SearchParams) {
    const from = new Date(p.departAt.getTime() - p.windowMin * 60_000);
    const to = new Date(p.departAt.getTime() + p.windowMin * 60_000);
    // Durée de visibilité : un trajet n'est cherchable que dans les N jours qui précèdent son départ.
    const visibleDays = (await this.settings?.tripSearchVisibleDaysBefore()) ?? 30;
    const horizon = new Date(Date.now() + visibleDays * 86_400_000);
    const policy = (await this.settings?.reviewRanking()) ?? DEFAULT_RANKING_POLICY;
    const originRadius = p.originRadiusM ?? p.maxWalkM;
    const destRadius = p.destRadiusM ?? p.maxWalkM;

    // Présélection géographique et métier en SQL ; le score est ensuite calculé par une fonction pure.
    const rows = await this.prisma.$queryRaw<Row[]>(Prisma.sql`
      WITH q AS (
        SELECT ST_SetSRID(ST_MakePoint(${p.originLng}::float8, ${p.originLat}::float8), 4326) AS o,
               ST_SetSRID(ST_MakePoint(${p.destLng}::float8, ${p.destLat}::float8), 4326) AS d
      ), r AS (
        SELECT t.id, t."driverId", t."departureAt", t."seatsAvailable", t."maxDetourMin", t."fareXof", t."currencyCode", t."bookingMode",
               t."originLabel", t."destinationLabel",
               ST_Y(t.origin::geometry) AS "originLat", ST_X(t.origin::geometry) AS "originLng",
               ST_Y(t.destination::geometry) AS "destinationLat", ST_X(t.destination::geometry) AS "destinationLng",
               (t.route IS NOT NULL) AS "hasRoute",
               COALESCE(t.route, ST_MakeLine(t.origin::geometry, t.destination::geometry)::geography) AS line
        FROM "Trip" t
        JOIN "Driver" dr ON dr."userId" = t."driverId"
        JOIN "User" u ON u.id = t."driverId"
        JOIN "Vehicle" v ON v.id = t."vehicleId"
        WHERE t.status = 'SCHEDULED'
          AND t."seatsAvailable" >= ${p.seats}
          AND t."departureAt" <= (${iso(horizon)}::timestamptz AT TIME ZONE 'UTC')
          ${filterSql(p)}
          AND t."departureAt" BETWEEN (${iso(from)}::timestamptz AT TIME ZONE 'UTC') AND (${iso(to)}::timestamptz AT TIME ZONE 'UTC')
          AND dr."verificationStatus" = 'VERIFIED' AND NOT dr.suspended AND u.status = 'ACTIVE'
          AND t."driverId" <> ${userId}
          AND NOT EXISTS (
            SELECT 1 FROM "Block" b
            WHERE (b."blockerId" = ${userId} AND b."blockedId" = t."driverId")
               OR (b."blockerId" = t."driverId" AND b."blockedId" = ${userId}))
      )
      SELECT r.id AS "tripId", r."driverId", r."departureAt", r."seatsAvailable", r."maxDetourMin", r."fareXof", r."currencyCode", r."bookingMode",
             r."originLabel", r."destinationLabel", r."hasRoute",
             r."originLat", r."originLng", r."destinationLat", r."destinationLng",
             ST_Distance(r.line, q.o::geography) AS "distOriginM",
             ST_Distance(r.line, q.d::geography) AS "distDestM",
             ST_LineLocatePoint(r.line::geometry, q.o) AS "fracOrigin",
             ST_LineLocatePoint(r.line::geometry, q.d) AS "fracDest",
             ST_Length(r.line) AS "routeLengthM"
      FROM r, q
      WHERE ST_DWithin(r.line, q.o::geography, ${originRadius}::float8)
        AND ST_DWithin(r.line, q.d::geography, ${destRadius}::float8)
      ORDER BY r."departureAt"
      LIMIT 200`);

    if (!rows.length) return { results: [], canCreateAlert: true };

    const driverIds = [...new Set(rows.map((r) => r.driverId))];
    const [ratings, cancels, drivers, vehicles] = await Promise.all([
      this.prisma.review.groupBy({ by: ['targetId'], where: { targetId: { in: driverIds } }, _avg: { rating: true }, _count: true }),
      this.cancelRates(driverIds),
      this.prisma.user.findMany({ where: { id: { in: driverIds } }, select: { id: true, firstName: true, identityStatus: true } }),
      this.prisma.trip.findMany({
        where: { id: { in: rows.map((r) => r.tripId) } },
        select: { id: true, vehicle: { select: TRIP_VEHICLE_SELECT } },
      }),
    ]);
    const rating = new Map(ratings.map((r) => [r.targetId, r._avg.rating]));
    const ratingCount = new Map(ratings.map((r) => [r.targetId, r._count]));
    const driverName = new Map(drivers.map((d) => [d.id, d.firstName]));
    const identityVerified = new Map(drivers.map((d) => [d.id, d.identityStatus === 'VERIFIED']));
    // Annonce publique : badge « Véhicule vérifié » et photos signées, jamais la plaque.
    const vehicleOf = new Map(await Promise.all(vehicles.map(async (v) => [v.id, await presentTripVehicle(this.storage, v.vehicle, false)] as const)));

    const candidates: Candidate[] = rows.map((r) => ({
      tripId: r.tripId,
      departureAt: new Date(r.departureAt),
      seatsAvailable: r.seatsAvailable,
      maxDetourMin: r.maxDetourMin,
      distOriginM: r.distOriginM,
      distDestM: r.distDestM,
      fracOrigin: r.fracOrigin,
      fracDest: r.fracDest,
      routeLengthM: r.routeLengthM,
      hasRoute: r.hasRoute,
      driverRating: rating.get(r.driverId) ?? null,
      driverRatingCount: ratingCount.get(r.driverId) ?? 0,
      driverCancelRate: cancels.get(r.driverId) ?? 0,
    }));

    const query: SearchQuery = {
      desiredAt: p.departAt,
      windowMin: p.windowMin,
      seats: p.seats,
      maxWalkM: Math.max(originRadius, destRadius),
      directDistanceM: haversineM({ lat: p.originLat, lng: p.originLng }, { lat: p.destLat, lng: p.destLng }),
    };

    const byId = new Map(rows.map((r) => [r.tripId, r]));
    const ranked = rankCandidates(candidates, query, policy).map((s) => {
      const r = byId.get(s.tripId)!;
      return {
        tripId: s.tripId,
        score: s.score,
        factors: s.factors,
        detourMin: s.detourMin,
        departureAt: r.departureAt,
        originLabel: r.originLabel,
        destinationLabel: r.destinationLabel,
        // Positions floutées : l'adresse exacte n'est révélée qu'après acceptation de la réservation.
        origin: { lat: blurCoord(r.originLat), lng: blurCoord(r.originLng) },
        destination: { lat: blurCoord(r.destinationLat), lng: blurCoord(r.destinationLng) },
        seatsAvailable: r.seatsAvailable,
        fareXof: r.fareXof,
        currencyCode: r.currencyCode,
        bookingMode: r.bookingMode,
        ...pricing(r.fareXof, p.seats),
        seatsRequested: p.seats,
        driver: {
          id: r.driverId,
          firstName: driverName.get(r.driverId) ?? null,
          verified: true,
          identityVerified: identityVerified.get(r.driverId) ?? false,
          rating: rating.get(r.driverId) ?? null,
          ratingCount: ratingCount.get(r.driverId) ?? 0,
        },
        vehicle: vehicleOf.get(r.tripId) ?? null,
      };
    });
    const results = applyPostFilters(ranked, p);
    return { results, canCreateAlert: results.length === 0 };
  }

  /** Part des réservations annulées par le conducteur, par conducteur. */
  private async cancelRates(driverIds: string[]): Promise<Map<string, number>> {
    const rows = await this.prisma.$queryRaw<{ driverId: string; rate: number }[]>(Prisma.sql`
      SELECT t."driverId",
             COUNT(*) FILTER (WHERE b."cancelledBy" = 'DRIVER')::float8 / NULLIF(COUNT(*), 0) AS rate
      FROM "Booking" b JOIN "Trip" t ON t.id = b."tripId"
      WHERE t."driverId" IN (${Prisma.join(driverIds)})
      GROUP BY t."driverId"`);
    return new Map(rows.map((r) => [r.driverId, r.rate ?? 0]));
  }
}
