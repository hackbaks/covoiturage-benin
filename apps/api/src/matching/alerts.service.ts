import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { MatchingService } from './matching.service';
import type { Env } from '../config/env';

interface Criteria {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  departAt?: string;
  seats?: number;
}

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

  async run(now = new Date()): Promise<number> {
    const alerts = await this.prisma.savedSearch.findMany({ where: { active: true }, take: 500 });
    let notified = 0;
    for (const alert of alerts) {
      const c = alert.criteria as unknown as Criteria;
      const departAt = c.departAt ? new Date(c.departAt) : null;
      if (!departAt || Number.isNaN(departAt.getTime())) continue;
      if (departAt.getTime() < now.getTime()) {
        await this.prisma.savedSearch.update({ where: { id: alert.id }, data: { active: false } }); // alerte périmée
        continue;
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
      if (!results.length) continue;
      await this.notifications.enqueue(alert.userId, 'ALERT_TRIP_AVAILABLE', { tripId: results[0].tripId, alertId: alert.id }, `alert:${alert.id}:${results[0].tripId}`);
      await this.prisma.savedSearch.update({ where: { id: alert.id }, data: { active: false } }); // une seule alerte par recherche
      notified++;
    }
    return notified;
  }
}
