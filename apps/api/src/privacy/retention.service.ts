import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { cutoff } from './retention';

/**
 * Purge quotidienne des données dont la durée de conservation est échue (doc 3 du dossier de gestion).
 * Chaque règle est indépendante : l'échec de l'une n'empêche pas les autres.
 * Les alertes d'urgence non traitées, les signalements ouverts et les trajets en cours ne sont jamais purgés.
 */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Cron('15 4 * * *', { timeZone: 'Africa/Porto-Novo' })
  async nightly() {
    if (this.config.get('JOBS_ENABLED', { infer: true })) await this.run().catch((e) => this.logger.error(e.message));
  }

  async run(now = new Date()): Promise<Record<string, number>> {
    const p = this.prisma;
    const rules: Record<string, () => Promise<number>> = {
      otp: async () => (await p.otpRequest.deleteMany({ where: { expiresAt: { lt: cutoff('otp', now) } } })).count,
      sessions: async () =>
        (await p.authSession.deleteMany({
          where: { OR: [{ expiresAt: { lt: cutoff('session', now) } }, { revokedAt: { lt: cutoff('session', now) } }] },
        })).count,
      searches: async () => (await p.searchEvent.deleteMany({ where: { createdAt: { lt: cutoff('search', now) } } })).count,
      notifications: async () =>
        (await p.notification.deleteMany({ where: { createdAt: { lt: cutoff('notification', now) }, status: { not: 'QUEUED' } } })).count,
      tripLocations: async () => (await p.tripLocation.deleteMany({ where: { updatedAt: { lt: cutoff('tripLocation', now) } } })).count,
      tripShares: async () =>
        (await p.tripShare.deleteMany({
          where: { OR: [{ expiresAt: { lt: cutoff('tripShare', now) } }, { revokedAt: { lt: cutoff('tripShare', now) } }] },
        })).count,
      messages: async () => (await p.message.deleteMany({ where: { createdAt: { lt: cutoff('message', now) } } })).count,
      emergencies: async () =>
        (await p.emergencyEvent.deleteMany({ where: { handled: true, handledAt: { lt: cutoff('emergencyHandled', now) } } })).count,
      reports: async () =>
        (await p.report.deleteMany({ where: { status: { in: ['RESOLVED', 'DISMISSED'] }, handledAt: { lt: cutoff('report', now) } } })).count,
      auditLogs: async () => (await p.auditLog.deleteMany({ where: { createdAt: { lt: cutoff('audit', now) } } })).count,
      rejectedDocuments: () => this.purgeRejectedDocuments(now),
    };

    const result: Record<string, number> = {};
    for (const [name, rule] of Object.entries(rules)) {
      try {
        result[name] = await rule();
      } catch (e) {
        result[name] = -1;
        this.logger.error(`Purge « ${name} » en échec : ${(e as Error).message}`);
      }
    }
    this.logger.log(`Purge : ${JSON.stringify(result)}`);
    return result;
  }

  /** Supprime le fichier avant la ligne : une ligne sans fichier se voit, un fichier sans ligne reste invisible et orphelin. */
  private async purgeRejectedDocuments(now: Date): Promise<number> {
    const docs = await this.prisma.driverDocument.findMany({
      where: { status: 'REJECTED', createdAt: { lt: cutoff('rejectedDocument', now) } },
      select: { id: true, storageKey: true },
      take: 200,
    });
    let n = 0;
    for (const d of docs) {
      await this.storage.delete(d.storageKey);
      await this.prisma.driverDocument.delete({ where: { id: d.id } });
      n++;
    }
    return n;
  }
}
