import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { evaluateEligibility } from '../drivers/eligibility';
import { ReviewDriverDto } from '../drivers/drivers.dto';
import { AuditService } from './audit.service';

@Injectable()
export class AdminDriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  list(status: VerificationStatus | undefined, take = 50, skip = 0) {
    take = Math.min(Math.max(take, 1), 100);
    skip = Math.max(skip, 0);
    return this.prisma.driver.findMany({
      where: status ? { verificationStatus: status } : undefined,
      orderBy: { createdAt: 'asc' },
      take,
      skip,
      select: {
        userId: true,
        verificationStatus: true,
        suspended: true,
        createdAt: true,
        user: { select: { firstName: true, lastName: true, phone: true } },
      },
    });
  }

  /** Détail d'un dossier avec liens de lecture temporaires ; chaque consultation est journalisée. */
  async detail(adminId: string, driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { userId: driverId },
      include: { documents: true, vehicles: true, user: { select: { firstName: true, lastName: true, phone: true } } },
    });
    if (!driver) throw new NotFoundException();

    const documents = await Promise.all(
      driver.documents.map(async ({ storageKey, ...doc }) => ({ ...doc, url: await this.storage.downloadUrl(storageKey) })),
    );
    await this.audit.record(adminId, 'DRIVER_DOCUMENTS_VIEWED', { type: 'Driver', id: driverId });
    return { ...driver, documents };
  }

  async review(adminId: string, driverId: string, dto: ReviewDriverDto) {
    const needsReason = dto.decision !== 'VERIFIED';
    if (needsReason && !dto.note?.trim()) throw new BadRequestException('Un motif est obligatoire');

    const driver = await this.prisma.driver.findUnique({
      where: { userId: driverId },
      include: { documents: true, vehicles: { select: { id: true } } },
    });
    if (!driver) throw new NotFoundException();

    if (dto.decision === 'VERIFIED') {
      // La décision est contrôlée par les mêmes règles que la publication.
      const check = evaluateEligibility({
        verificationStatus: VerificationStatus.VERIFIED,
        suspended: false,
        vehicleCount: driver.vehicles.length,
        documents: driver.documents,
      });
      if (!check.eligible) throw new BadRequestException(check.reasons);
    }

    const verified = dto.decision === 'VERIFIED';
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.driverDocument.updateMany({
        where: { driverId, status: { in: [VerificationStatus.SUBMITTED, VerificationStatus.UNDER_REVIEW] } },
        data: { status: dto.decision, reviewedBy: adminId, reviewNote: dto.note },
      });
      return tx.driver.update({
        where: { userId: driverId },
        data: {
          verificationStatus: dto.decision,
          rejectionReason: verified ? null : dto.note,
          verifiedAt: verified ? new Date() : null,
          suspended: verified ? false : driver.suspended,
        },
        select: { userId: true, verificationStatus: true, suspended: true },
      });
    });
    await this.prisma.notification.create({
      data: {
        userId: driverId,
        channel: 'PUSH',
        type: `DRIVER_${dto.decision}`,
        payload: { note: dto.note ?? null },
        dedupeKey: `driver-review:${driverId}:${Date.now()}`,
      },
    });
    await this.audit.record(adminId, `DRIVER_${dto.decision}`, { type: 'Driver', id: driverId }, { note: dto.note ?? null });
    return updated;
  }

  async setSuspended(adminId: string, driverId: string, suspended: boolean, reason?: string) {
    const exists = await this.prisma.driver.findUnique({ where: { userId: driverId }, select: { userId: true } });
    if (!exists) throw new NotFoundException();
    const updated = await this.prisma.driver.update({
      where: { userId: driverId },
      data: { suspended },
      select: { userId: true, suspended: true },
    });
    await this.audit.record(adminId, suspended ? 'DRIVER_SUSPENDED' : 'DRIVER_REACTIVATED', { type: 'Driver', id: driverId }, { reason: reason ?? null });
    return updated;
  }
}
