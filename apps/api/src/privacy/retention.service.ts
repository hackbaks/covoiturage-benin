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
      // Centre de notifications : seules les lignes IN_APP de plus de 30 jours (rien d'autre n'est touché ici).
      inAppNotifications: async () =>
        (await p.notification.deleteMany({ where: { channel: 'IN_APP', createdAt: { lt: cutoff('inAppNotification', now) } } })).count,
      // Une position n'est jamais purgée tant que le trajet est en cours.
      tripLocations: async () =>
        (await p.tripLocation.deleteMany({ where: { updatedAt: { lt: cutoff('tripLocation', now) }, trip: { status: { not: 'IN_PROGRESS' } } } })).count,
      tripShares: async () =>
        (await p.tripShare.deleteMany({
          where: { OR: [{ expiresAt: { lt: cutoff('tripShare', now) } }, { revokedAt: { lt: cutoff('tripShare', now) } }] },
        })).count,
      messages: () => this.purgeMessages(now),
      emergencies: async () =>
        (await p.emergencyEvent.deleteMany({ where: { handled: true, handledAt: { lt: cutoff('emergencyHandled', now) } } })).count,
      reports: async () =>
        (await p.report.deleteMany({ where: { status: { in: ['RESOLVED', 'DISMISSED'] }, handledAt: { lt: cutoff('report', now) } } })).count,
      // Jamais de purge du journal d'audit, des paiements, remboursements, reversements ni du grand livre :
      // conservation de 7 ans minimum (obligation fiscale, FEATURES.md 12.6 et 14.7) et tables en écriture seule.
      rejectedDocuments: () => this.purgeRejectedDocuments(now),
      rejectedIdentities: () => this.purgeRejectedIdentities(now),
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

  /**
   * Les messages cités par un signalement encore ouvert (ou traité depuis moins longtemps que la durée de conservation
   * des signalements) sont des preuves : on les garde, ainsi que ceux de la réservation visée.
   */
  private async purgeMessages(now: Date): Promise<number> {
    const evidence = await this.prisma.report.findMany({
      where: {
        OR: [{ messageId: { not: null } }, { bookingId: { not: null } }],
        AND: [{ OR: [{ status: { in: ['OPEN', 'IN_REVIEW'] } }, { handledAt: { gte: cutoff('report', now) } }] }],
      },
      select: { messageId: true, bookingId: true },
    });
    const messageIds = evidence.flatMap((r) => (r.messageId ? [r.messageId] : []));
    const bookingIds = evidence.flatMap((r) => (r.bookingId ? [r.bookingId] : []));
    return (
      await this.prisma.message.deleteMany({
        where: { createdAt: { lt: cutoff('message', now) }, id: { notIn: messageIds }, bookingId: { notIn: bookingIds } },
      })
    ).count;
  }

  /** Supprime le fichier avant la ligne : une ligne sans fichier se voit, un fichier sans ligne reste invisible et orphelin. */
  private async purgeRejectedDocuments(now: Date): Promise<number> {
    const docs = await this.prisma.driverDocument.findMany({
      where: { status: 'REJECTED', createdAt: { lt: cutoff('rejectedDocument', now) } },
      select: { id: true, storageKey: true },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    let n = 0;
    for (const d of docs) {
      // Un fichier récalcitrant ne doit pas bloquer les autres : on le journalise et on passe au suivant.
      try {
        await this.storage.delete(d.storageKey);
        await this.prisma.driverDocument.delete({ where: { id: d.id } });
        n++;
      } catch (e) {
        this.logger.warn(`Pièce ${d.id} non supprimée : ${(e as Error).message}`);
      }
    }
    return n;
  }

  /**
   * Documents d'identité rejetés dont le délai (`purgeAfter`) est échu : objet de stockage puis ligne.
   * Les dossiers vérifiés ou en attente ne sont jamais concernés. La trace d'audit (sans donnée personnelle) est conservée.
   */
  private async purgeRejectedIdentities(now: Date): Promise<number> {
    const docs = await this.prisma.identityVerification.findMany({
      where: { status: 'REJECTED', purgeAfter: { lte: now } },
      select: { id: true, userId: true, storageKey: true },
      orderBy: { purgeAfter: 'asc' },
      take: 200,
    });
    let n = 0;
    for (const d of docs) {
      // Un échec de stockage ou de base ne bloque pas les autres dossiers : il sera retenté à la prochaine purge.
      try {
        await this.storage.delete(d.storageKey);
        await this.prisma.identityVerification.delete({ where: { id: d.id } });
        n++;
      } catch (e) {
        this.logger.warn(`Pièce d'identité ${d.id} non supprimée : ${(e as Error).message}`);
        continue;
      }
      await this.prisma.auditLog
        .create({ data: { actorId: null, action: 'IDENTITY_PURGED', targetType: 'User', targetId: d.userId, metadata: { verificationId: d.id } } })
        .catch((e: Error) => this.logger.warn(`Audit de purge non écrit (${d.id}) : ${e.message}`));
    }
    return n;
  }
}
