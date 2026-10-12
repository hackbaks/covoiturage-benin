import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { DriverStats, evaluateAbuse } from './abuse.rules';
import type { Env } from '../config/env';

/** Analyse quotidienne : alimente la file de la modération. Aucune sanction automatique. */
@Injectable()
export class AbuseService {
  private readonly logger = new Logger(AbuseService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Cron('30 3 * * *', { timeZone: 'Africa/Porto-Novo' })
  async nightly() {
    if (this.config.get('JOBS_ENABLED', { infer: true })) await this.run().catch((e) => this.logger.error(e.message));
  }

  /** Statistiques par conducteur calculées en quelques requêtes agrégées (pas une requête par conducteur). */
  async collectStats(now: Date): Promise<DriverStats[]> {
    const iso = (ms: number) => new Date(now.getTime() - ms).toISOString();
    const utc = (ms: number) => Prisma.sql`(${iso(ms)}::timestamptz AT TIME ZONE 'UTC')`;
    const DAY = 86_400_000;

    const [passengers, trips, bookings, reports] = await Promise.all([
      this.prisma.$queryRaw<{ id: string; n: number }[]>(Prisma.sql`
        SELECT t."driverId" AS id, COALESCE(SUM(b.seats), 0)::int AS n
        FROM "Booking" b JOIN "Trip" t ON t.id = b."tripId"
        WHERE b.status = 'ACCEPTED' AND b."decidedAt" >= ${utc(DAY)} GROUP BY t."driverId"`),
      this.prisma.$queryRaw<{ id: string; n: number }[]>(Prisma.sql`
        SELECT "driverId" AS id, COUNT(*)::int AS n FROM "Trip"
        WHERE "recurringId" IS NULL AND "createdAt" >= ${utc(7 * DAY)} GROUP BY "driverId"`),
      this.prisma.$queryRaw<{ id: string; total: number; cancelled: number }[]>(Prisma.sql`
        SELECT t."driverId" AS id, COUNT(*)::int AS total,
               COUNT(*) FILTER (WHERE b."cancelledBy" = 'DRIVER')::int AS cancelled
        FROM "Booking" b JOIN "Trip" t ON t.id = b."tripId"
        WHERE b."createdAt" >= ${utc(30 * DAY)} GROUP BY t."driverId"`),
      this.prisma.$queryRaw<{ id: string; n: number }[]>(Prisma.sql`
        SELECT "targetId" AS id, COUNT(DISTINCT "authorId")::int AS n FROM "Report"
        WHERE "targetId" IS NOT NULL AND "createdAt" >= ${utc(30 * DAY)} GROUP BY "targetId"`),
    ]);

    const stats = new Map<string, DriverStats>();
    const get = (userId: string) => {
      if (!stats.has(userId)) {
        stats.set(userId, { userId, acceptedPassengers24h: 0, tripsPublished7d: 0, bookings30d: 0, driverCancelled30d: 0, distinctReporters30d: 0 });
      }
      return stats.get(userId)!;
    };
    passengers.forEach((r) => (get(r.id).acceptedPassengers24h = r.n));
    trips.forEach((r) => (get(r.id).tripsPublished7d = r.n));
    bookings.forEach((r) => Object.assign(get(r.id), { bookings30d: r.total, driverCancelled30d: r.cancelled }));
    reports.forEach((r) => (get(r.id).distinctReporters30d = r.n));
    return [...stats.values()];
  }

  async run(now = new Date()): Promise<number> {
    const thresholds = await this.settings.abuseThresholds();
    const day = now.toISOString().slice(0, 10);
    const data: Prisma.AbuseFlagCreateManyInput[] = [];
    for (const stats of await this.collectStats(now)) {
      for (const f of evaluateAbuse(stats, thresholds)) {
        data.push({ userId: stats.userId, kind: f.kind, day, details: f.details });
      }
    }
    // Un seul signalement par utilisateur, type et jour : relancer l'analyse ne crée aucun doublon.
    const res = await this.prisma.abuseFlag.createMany({ data, skipDuplicates: true });
    if (res.count) this.logger.warn(`${res.count} comportement(s) inhabituel(s) à examiner`);
    return res.count;
  }
}
