import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { MatchingService } from './matching.service';
import { SavedCriteria, criteriaToParams } from './saved-searches.service';
import type { Env } from '../config/env';

interface Criteria {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  departAt?: string;
  seats?: number;
}

export const MAX_ACTIVE_ALERTS = 10;
const PAGE_SIZE = 200;
/** Les alertes désactivées (déclenchées ou périmées) sont purgées après ce délai. */
const INACTIVE_RETENTION_MS = 30 * 86_400_000;

/** « Prévenez-moi si un trajet apparaît » : relance les recherches enregistrées et notifie une seule fois. */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matching: MatchingService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Interval(10 * 60_000)
  async tick() {
    if (this.config.get('JOBS_ENABLED', { infer: true })) await this.run().catch((e) => this.logger.error(e.message));
  }

  /** Crée une alerte ; le plafond est vérifié sous verrou consultatif par utilisateur (pas de course entre deux créations). */
  async create(userId: string, criteria: unknown) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`alerts:${userId}`}))`);
      const active = await tx.savedSearch.count({ where: { userId, active: true } });
      if (active >= MAX_ACTIVE_ALERTS) throw new UnprocessableEntityException(`${MAX_ACTIVE_ALERTS} alertes actives maximum`);
      return tx.savedSearch.create({ data: { userId, criteria: JSON.parse(JSON.stringify(criteria)) }, select: { id: true, criteria: true, createdAt: true } });
    });
  }

  /** Suppression réelle (et non simple désactivation) : la table ne grossit pas indéfiniment. */
  async remove(userId: string, id: string) {
    await this.prisma.savedSearch.deleteMany({ where: { id, userId } });
  }

  async purgeInactive(now = new Date()) {
    const res = await this.prisma.savedSearch.deleteMany({ where: { active: false, createdAt: { lt: new Date(now.getTime() - INACTIVE_RETENTION_MS) } } });
    return res.count;
  }

  /** Passe sur toutes les alertes actives, par pages triées ; l'échec d'une alerte n'interrompt pas les suivantes. */
  async run(now = new Date()): Promise<number> {
    let notified = 0;
    let cursor: string | undefined;
    for (;;) {
      const page = await this.prisma.savedSearch.findMany({
        where: { active: true }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: PAGE_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }).catch((e: Error) => {
        this.logger.warn(`Alertes : page illisible (${e.message})`);
        return [];
      });
      if (!page.length) break;
      for (const alert of page) {
        try {
          notified += await this.runOne(alert, now);
        } catch (e) {
          this.logger.warn(`Alerte ${alert.id} : ${(e as Error).message}`);
        }
      }
      cursor = page[page.length - 1].id;
      if (page.length < PAGE_SIZE) break;
    }
    await this.purgeInactive(now).catch((e: Error) => this.logger.warn(`Purge des alertes : ${e.message}`));
    return notified;
  }

  private async runOne(alert: { id: string; userId: string; criteria: Prisma.JsonValue }, now: Date): Promise<number> {
    let notified = 0;
    {
      if ((alert.criteria as { saved?: boolean } | null)?.saved === true) {
        return this.runSaved(alert.id, alert.userId, alert.criteria as unknown as SavedCriteria, now);
      }
      const c = alert.criteria as unknown as Criteria;
      const departAt = c.departAt ? new Date(c.departAt) : null;
      if (!departAt || Number.isNaN(departAt.getTime())) return 0;
      if (departAt.getTime() < now.getTime()) {
        await this.prisma.savedSearch.update({ where: { id: alert.id }, data: { active: false } }); // alerte périmée
        return 0;
      }
      const { results } = await this.matching.search(alert.userId, {
        originLat: c.origin.lat,
        originLng: c.origin.lng,
        destLat: c.destination.lat,
        destLng: c.destination.lng,
        departAt,
        windowMin: 90,
        seats: c.seats ?? 1,
        maxWalkM: 1500,
      }, { log: false });
      if (!results.length) return 0;
      await this.notifications.enqueue(alert.userId, 'ALERT_TRIP_AVAILABLE', { tripId: results[0].tripId, alertId: alert.id }, `alert:${alert.id}:${results[0].tripId}`);
      await this.prisma.savedSearch.update({ where: { id: alert.id }, data: { active: false } }); // une seule alerte par recherche
      notified++;
    }
    return notified;
  }

  /**
   * Recherche sauvegardée : reste active et prévient pour chaque NOUVEAU trajet compatible (jamais deux fois
   * pour le même), au plus trois par passage. Une recherche datée dont la date est passée est désactivée.
   */
  private async runSaved(id: string, userId: string, c: SavedCriteria, now: Date): Promise<number> {
    if (!c.alerts) return 0;
    const params = criteriaToParams(c, now);
    if (!params) {
      await this.prisma.savedSearch.update({ where: { id }, data: { active: false } });
      return 0;
    }
    const { results } = await this.matching.search(userId, params, { log: false });
    const top = results.slice(0, 5);
    if (!top.length) return 0;
    const known = new Set(
      (await this.prisma.notification.findMany({ where: { dedupeKey: { in: top.map((r) => `alert:${id}:${r.tripId}`) } }, select: { dedupeKey: true } })).map((n) => n.dedupeKey),
    );
    const fresh = top.filter((r) => !known.has(`alert:${id}:${r.tripId}`)).slice(0, 3);
    for (const r of fresh) await this.notifications.enqueue(userId, 'ALERT_TRIP_AVAILABLE', { tripId: r.tripId, alertId: id }, `alert:${id}:${r.tripId}`);
    return fresh.length ? 1 : 0;
  }
}
