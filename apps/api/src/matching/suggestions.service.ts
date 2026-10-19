import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface PlaceSuggestion {
  label: string;
  kind: 'MEETING_POINT' | 'FREQUENT';
  zone?: string;
  lat?: number;
  lng?: number;
  /** Nombre de trajets récents passant par ce lieu (lieux fréquents). */
  trips?: number;
}

export const MIN_QUERY = 2;
export const MAX_QUERY = 60;
const PER_SOURCE = 5;
const RECENT_DAYS = 180;
const SCAN_LIMIT = 1500;
/** Un lieu libre n'est proposé que s'il apparaît dans au moins ce nombre de trajets : le libellé d'un seul conducteur reste privé. */
export const MIN_FREQUENT_TRIPS = 3;

/** Échappe les jokers LIKE pour que la saisie soit toujours lue comme du texte. */
export function toLikePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function normalizeQuery(raw: string | undefined): string | null {
  const q = (raw ?? '').trim().replace(/\s+/g, ' ');
  return q.length >= MIN_QUERY && q.length <= MAX_QUERY ? q : null;
}

/** Fusionne les sources en gardant l'ordre ; un même libellé (sans casse) n'apparaît qu'une fois. */
export function mergeSuggestions(...lists: PlaceSuggestion[][]): PlaceSuggestion[] {
  const seen = new Set<string>();
  return lists.flat().filter((s) => {
    const key = s.label.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Autocomplétion des lieux : points de rendez-vous approuvés, puis lieux fréquents des trajets récents. */
@Injectable()
export class SuggestionsService {
  constructor(private readonly prisma: PrismaService) {}

  async suggest(raw: string | undefined): Promise<PlaceSuggestion[]> {
    const q = normalizeQuery(raw);
    if (!q) return [];
    const pattern = toLikePattern(q);
    const prefix = `${pattern.slice(1)}`; // « texte% » pour favoriser les débuts de mot
    const [points, frequent] = await Promise.all([this.meetingPoints(pattern, prefix), this.frequentPlaces(pattern, prefix)]);
    return mergeSuggestions(points, frequent).slice(0, PER_SOURCE * 2);
  }

  private async meetingPoints(pattern: string, prefix: string): Promise<PlaceSuggestion[]> {
    const rows = await this.prisma.$queryRaw<{ name: string; zone: string; lat: number; lng: number }[]>(Prisma.sql`
      SELECT name, zone, ST_Y(point::geometry) AS lat, ST_X(point::geometry) AS lng
      FROM "MeetingPoint"
      WHERE approved AND (name ILIKE ${pattern} ESCAPE '\\' OR zone ILIKE ${pattern} ESCAPE '\\')
      ORDER BY (name ILIKE ${prefix} ESCAPE '\\') DESC, name
      LIMIT ${PER_SOURCE}`);
    return rows.map((r) => ({ label: r.name, kind: 'MEETING_POINT' as const, zone: r.zone, lat: r.lat, lng: r.lng }));
  }

  private async frequentPlaces(pattern: string, prefix: string): Promise<PlaceSuggestion[]> {
    const rows = await this.prisma.$queryRaw<{ label: string; n: number }[]>(Prisma.sql`
      SELECT label, COUNT(*)::int AS n FROM (
        (SELECT "originLabel" AS label FROM "Trip"
          WHERE status IN ('SCHEDULED','IN_PROGRESS','COMPLETED') AND "departureAt" > now() - make_interval(days => ${RECENT_DAYS}::int)
          ORDER BY "departureAt" DESC LIMIT ${SCAN_LIMIT})
        UNION ALL
        (SELECT "destinationLabel" AS label FROM "Trip"
          WHERE status IN ('SCHEDULED','IN_PROGRESS','COMPLETED') AND "departureAt" > now() - make_interval(days => ${RECENT_DAYS}::int)
          ORDER BY "departureAt" DESC LIMIT ${SCAN_LIMIT})
      ) places
      WHERE label ILIKE ${pattern} ESCAPE '\\'
      GROUP BY label
      HAVING COUNT(*) >= ${MIN_FREQUENT_TRIPS}
      ORDER BY (label ILIKE ${prefix} ESCAPE '\\') DESC, n DESC, label
      LIMIT ${PER_SOURCE}`);
    return rows.map((r) => ({ label: r.label, kind: 'FREQUENT' as const, trips: r.n }));
  }
}
