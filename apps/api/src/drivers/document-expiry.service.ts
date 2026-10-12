import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { REQUIRED_DOCUMENT_TYPES } from './eligibility';
import type { Env } from '../config/env';

/** Tâche quotidienne : alerte avant expiration, suspension quand une pièce obligatoire expire. */
@Injectable()
export class DocumentExpiryService {
  private readonly logger = new Logger(DocumentExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Cron('0 3 * * *', { timeZone: 'Africa/Porto-Novo' })
  async run() {
    const warned = await this.warnExpiringSoon();
    const suspended = await this.suspendExpired();
    this.logger.log(`Pièces : ${warned} alertes, ${suspended} conducteurs suspendus`);
  }

  /** Une notification par pièce (clé de déduplication) : relancer la tâche ne crée aucun doublon. */
  async warnExpiringSoon(now = new Date()): Promise<number> {
    const days = this.config.get('DOCUMENT_EXPIRY_WARNING_DAYS', { infer: true });
    const limit = new Date(now.getTime() + days * 86_400_000);
    const docs = await this.prisma.driverDocument.findMany({
      where: { expiresAt: { gt: now, lte: limit }, status: { not: VerificationStatus.REJECTED } },
      select: { id: true, type: true, expiresAt: true, driverId: true },
    });
    const result = await this.prisma.notification.createMany({
      data: docs.map((d) => ({
        userId: d.driverId,
        channel: 'PUSH' as const,
        type: 'DOCUMENT_EXPIRING',
        payload: { documentId: d.id, documentType: d.type, expiresAt: d.expiresAt!.toISOString() },
        dedupeKey: `doc-expiring:${d.id}`,
      })),
      skipDuplicates: true,
    });
    return result.count;
  }

  async suspendExpired(now = new Date()): Promise<number> {
    const expired = await this.prisma.driverDocument.findMany({
      where: {
        type: { in: REQUIRED_DOCUMENT_TYPES },
        expiresAt: { lte: now },
        status: { not: VerificationStatus.REJECTED },
        driver: { suspended: false },
      },
      select: { driverId: true },
      distinct: ['driverId'],
    });
    if (!expired.length) return 0;
    const ids = expired.map((d) => d.driverId);
    await this.prisma.$transaction([
      this.prisma.driver.updateMany({
        where: { userId: { in: ids } },
        data: { suspended: true, verificationStatus: VerificationStatus.TO_COMPLETE },
      }),
      this.prisma.auditLog.createMany({
        data: ids.map((id) => ({ actorId: null, action: 'DRIVER_AUTO_SUSPENDED_EXPIRED_DOCUMENT', targetType: 'Driver', targetId: id })),
      }),
      this.prisma.notification.createMany({
        data: ids.map((id) => ({
          userId: id,
          channel: 'PUSH' as const,
          type: 'DOCUMENT_EXPIRED',
          payload: {},
          dedupeKey: `doc-expired:${id}:${now.toISOString().slice(0, 10)}`,
        })),
        skipDuplicates: true,
      }),
    ]);
    return ids.length;
  }
}
