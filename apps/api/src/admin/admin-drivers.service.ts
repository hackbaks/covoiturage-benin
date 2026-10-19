import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { evaluateEligibility } from '../drivers/eligibility';
import { ReviewDriverDto } from '../drivers/drivers.dto';
import { IDENTITY_LINK_TTL_SECONDS } from '../identity/identity.rules';
import { AuditService } from './audit.service';
import { maskPhoneForStaff } from './phone-mask';

const PENDING_DOC: VerificationStatus[] = [VerificationStatus.SUBMITTED, VerificationStatus.UNDER_REVIEW];
const maskUser = <T extends { phone: string }>(u: T): T => ({ ...u, phone: maskPhoneForStaff(u.phone) });

@Injectable()
export class AdminDriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async list(status: VerificationStatus | undefined, take = 50, skip = 0) {
    take = Math.min(Math.max(take, 1), 100);
    skip = Math.max(skip, 0);
    const rows = await this.prisma.driver.findMany({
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
    return rows.map((r) => ({ ...r, user: maskUser(r.user) }));
  }

  /** Détail d'un dossier : métadonnées des pièces seulement (ni clé de stockage ni lien). La lecture d'une pièce passe par documentUrl. */
  async detail(adminId: string, driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { userId: driverId },
      include: { documents: true, vehicles: true, user: { select: { firstName: true, lastName: true, phone: true } } },
    });
    if (!driver) throw new NotFoundException();
    const documents = driver.documents.map(({ storageKey: _storageKey, ...doc }) => doc);
    await this.audit.record(adminId, 'DRIVER_VIEWED', { type: 'Driver', id: driverId });
    return { ...driver, user: maskUser(driver.user), documents };
  }

  /** Lien de lecture d'une pièce (60 s) : la consultation est écrite dans l'audit AVANT que le lien ne soit remis. */
  async documentUrl(adminId: string, driverId: string, docId: string) {
    const doc = await this.prisma.driverDocument.findFirst({ where: { id: docId, driverId }, select: { id: true, storageKey: true } });
    if (!doc) throw new NotFoundException();
    await this.audit.record(adminId, 'DRIVER_DOCUMENT_VIEWED', { type: 'Driver', id: driverId }, { documentId: doc.id });
    const url = await this.storage.downloadUrl(doc.storageKey, IDENTITY_LINK_TTL_SECONDS);
    return { url, expiresInSeconds: IDENTITY_LINK_TTL_SECONDS };
  }

  async review(adminId: string, driverId: string, dto: ReviewDriverDto) {
    if (driverId === adminId) throw new ForbiddenException('Vous ne pouvez pas décider de votre propre dossier');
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
    const readIds = driver.documents.filter((d) => PENDING_DOC.includes(d.status)).map((d) => d.id).sort();
    const updated = await this.prisma.$transaction(async (tx) => {
      // Relecture dans la transaction : un document déposé depuis la consultation n'est jamais validé à l'aveugle.
      const nowIds = (await tx.driverDocument.findMany({ where: { driverId, status: { in: PENDING_DOC } }, select: { id: true } })).map((d) => d.id).sort();
      if (nowIds.join() !== readIds.join()) throw new ConflictException('Le dossier a changé depuis votre consultation : rechargez puis réessayez');
      await tx.driverDocument.updateMany({
        where: { id: { in: readIds }, driverId, status: { in: PENDING_DOC } },
        data: { status: dto.decision, reviewedBy: adminId, reviewNote: dto.note },
      });
      const guard = await tx.driver.updateMany({
        where: { userId: driverId, verificationStatus: driver.verificationStatus },
        data: {
          verificationStatus: dto.decision,
          rejectionReason: verified ? null : dto.note,
          verifiedAt: verified ? new Date() : null,
          suspended: verified ? false : driver.suspended,
        },
      });
      if (guard.count !== 1) throw new ConflictException('Ce dossier a déjà été traité');
      return tx.driver.findUniqueOrThrow({ where: { userId: driverId }, select: { userId: true, verificationStatus: true, suspended: true } });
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
