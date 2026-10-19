import { HttpException, HttpStatus, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { LatLng, MapsProvider, PlaceSuggestion, RouteResult } from './maps.types';

const ROUTE_TTL_MS = 6 * 3_600_000;
const GEOCODE_TTL_MS = 24 * 3_600_000;
const AUTOCOMPLETE_TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 2000;

/** Cache mémoire à durée limitée : évite les appels facturés répétés pour les mêmes requêtes. */
class TtlCache<T> {
  private readonly map = new Map<string, { value: T; expires: number }>();

  get(key: string): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires < Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: T, ttlMs: number) {
    if (this.map.size >= MAX_ENTRIES) this.map.delete(this.map.keys().next().value as string);
    this.map.set(key, { value, expires: Date.now() + ttlMs });
  }
}

const round = (n: number) => n.toFixed(4); // ≈ 11 m
const norm = (s: string) => s.trim().toLowerCase();

@Injectable()
export class MapsService {
  private readonly routes = new TtlCache<RouteResult>();
  private readonly geocodes = new TtlCache<PlaceSuggestion | null>();
  private readonly suggestions = new TtlCache<PlaceSuggestion[]>();

  constructor(
    private readonly provider: MapsProvider,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  /**
   * Quota quotidien d'appels d'itinéraire FACTURÉS (hors cache) par utilisateur. Le compteur est incrémenté de façon atomique
   * en base : il tient d'une instance de l'API à l'autre. Sans utilisateur ou sans base (tests unitaires), pas de quota.
   */
  private async consumeRouteQuota(userId: string, now = new Date()) {
    if (!this.prisma || !this.settings) return;
    const quota = await this.settings.dailyRouteQuota();
    const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO "MapRouteUsage" ("userId","day","count") VALUES (${userId}, ${day}, 1)
      ON CONFLICT ("userId","day") DO UPDATE SET "count" = "MapRouteUsage"."count" + 1
      RETURNING "count"`;
    if ((rows[0]?.count ?? 0) > quota) throw new HttpException('Quota quotidien de calculs d’itinéraire atteint, réessayez demain', HttpStatus.TOO_MANY_REQUESTS);
    // Les compteurs des jours passés ne servent plus à rien.
    if (rows[0]?.count === 1) await this.prisma.mapRouteUsage.deleteMany({ where: { day: { lt: new Date(day.getTime() - 2 * 86_400_000) } } });
  }

  async autocomplete(query: string): Promise<PlaceSuggestion[]> {
    const key = norm(query);
    const cached = this.suggestions.get(key);
    if (cached) return cached;
    const result = await this.provider.autocomplete(query);
    this.suggestions.set(key, result, AUTOCOMPLETE_TTL_MS);
    return result;
  }

  async geocode(address: string): Promise<PlaceSuggestion | null> {
    const key = norm(address);
    const cached = this.geocodes.get(key);
    if (cached !== undefined) return cached;
    const result = await this.provider.geocode(address);
    this.geocodes.set(key, result, GEOCODE_TTL_MS);
    return result;
  }

  async route(origin: LatLng, destination: LatLng, opts: { userId?: string } = {}): Promise<RouteResult> {
    const key = `${round(origin.lat)},${round(origin.lng)}>${round(destination.lat)},${round(destination.lng)}`;
    const cached = this.routes.get(key);
    if (cached) return cached;
    if (opts.userId) await this.consumeRouteQuota(opts.userId);
    const result = await this.provider.route(origin, destination);
    this.routes.set(key, result, ROUTE_TTL_MS);
    return result;
  }
}
