import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma, VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { DRIVER_STATUSES, DriverStatus, driverStatusOf } from '../drivers/driver-status';
import { evaluateEligibility } from '../drivers/eligibility';
import { SettingsService } from '../settings/settings.service';
import { TripsService } from '../trips/trips.service';
import { ReviewDriverDto } from '../drivers/drivers.dto';
import { AuditService } from './audit.service';

@Injectable()
export class AdminDriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    @Optional() private readonly settings?: SettingsService,
    @Optional() private readonly trips?: TripsService,
  ) {}

  /**
   * Traduit un statut du cahier en filtre de base de données. Miroir de `driverStatusOf` (un test compare les deux sur tous les
   * cas) : suspendu (`suspendedFor` ≠ pièce expirée) / expiré (pièce expirée) d'abord, puis l'état de vérification.
   */
  static statusWhere(status: DriverStatus): Prisma.DriverWhereInput {
    const active: Prisma.DriverWhereInput = { suspended: false };
    const personalDocs = { documents: { some: { vehicleId: null } } };
    switch (status) {
      case 'EXPIRED': return { suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' };
      case 'SUSPENDED': return { suspended: true, OR: [{ suspendedFor: null }, { suspendedFor: { not: 'DOCUMENT_EXPIRED' } }] };
      case 'APPROVED': return { ...active, verificationStatus: VerificationStatus.VERIFIED };
      case 'REJECTED': return { ...active, verificationStatus: VerificationStatus.REJECTED };
      case 'DRAFT': return { ...active, verificationStatus: VerificationStatus.SUBMITTED, NOT: personalDocs };
      case 'PENDING_REVIEW':
        return { ...active, OR: [{ verificationStatus: { in: [VerificationStatus.UNDER_REVIEW, VerificationStatus.TO_COMPLETE] } }, { verificationStatus: VerificationStatus.SUBMITTED, ...personalDocs }] };
    }
  }

  async list(status: string | undefined, take = 50, skip = 0) {
    take = Math.min(Math.max(take, 1), 100);
    skip = Math.max(skip, 0);
    const rows = await this.prisma.driver.findMany({
      // Statut du cahier (calculé) ou, comme avant, statut de vérification stocké.
      where: !status ? undefined : (DRIVER_STATUSES as readonly string[]).includes(status) ? AdminDriversService.statusWhere(status as DriverStatus) : { verificationStatus: status as VerificationStatus },
      orderBy: { createdAt: 'asc' },
      take,
      skip,
      select: {
        userId: true,
        verificationStatus: true,
        suspended: true,
        suspendedFor: true,
        suspendedAt: true,
        suspensionReason: true,
        createdAt: true,
        user: { select: { firstName: true, lastName: true, phone: true } },
        _count: { select: { documents: { where: { vehicleId: null } } } },
      },
    });
    return rows.map(({ _count, ...d }) => ({ ...d, ...driverStatusOf({ ...d, personalDocumentCount: _count.documents }) }));
  }

  /** Détail d'un dossier avec liens de lecture temporaires ; chaque consultation est journalisée. */
  async detail(adminId: string, driverId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { userId: driverId },
      include: { documents: true, vehicles: true, user: { select: { firstName: true, lastName: true, phone: true } } },
    });
    if (!driver) throw new NotFoundException();
    const statusView = driverStatusOf({ ...driver, personalDocumentCount: driver.documents.filter((d) => !d.vehicleId).length });

    const documents = await Promise.all(
      driver.documents.map(async ({ storageKey, ...doc }) => ({ ...doc, url: await this.storage.downloadUrl(storageKey) })),
    );
    await this.audit.record(adminId, 'DRIVER_DOCUMENTS_VIEWED', { type: 'Driver', id: driverId });
    return { ...driver, ...statusView, documents };
  }

  async review(adminId: string, driverId: string, dto: ReviewDriverDto) {
    const needsReason = dto.decision !== 'VERIFIED';
    if (needsReason && !dto.note?.trim()) throw new BadRequestException('Un motif est obligatoire');

    const driver = await this.prisma.driver.findUnique({
      where: { userId: driverId },
      include: { documents: true, vehicles: { select: { id: true } }, user: { select: { countryId: true } } },
    });
    if (!driver) throw new NotFoundException();
    const requirements = this.settings ? await this.settings.documentRequirements(driver.user.countryId) : undefined;

    if (dto.decision === 'VERIFIED') {
      // La décision est contrôlée par les mêmes règles que la publication (pièces du conducteur ; celles du véhicule se vérifient avec lui).
      const check = evaluateEligibility(
        {
          verificationStatus: VerificationStatus.VERIFIED,
          suspended: false,
          vehicleCount: driver.vehicles.length,
          // Les pièces personnelles seulement : le conducteur est approuvé avant ou indépendamment de ses véhicules.
          documents: driver.documents.filter((d) => !d.vehicleId),
        },
        new Date(),
        requirements?.driver,
      );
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
          // Version de la politique de vérification appliquée : preuve de ce qui était exigé à l'approbation.
          verifiedPolicyVersion: verified ? (requirements?.version ?? 1) : null,
          suspended: verified ? false : driver.suspended,
          suspendedFor: verified ? null : driver.suspendedFor,
          ...(verified ? { suspendedAt: null, suspensionReason: null } : {}),
        },
        select: { userId: true, verificationStatus: true, suspended: true, verifiedPolicyVersion: true },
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

  /**
   * Suspension / réactivation. La suspension enregistre sa date et le motif saisi par l'administrateur, puis annule les
   * trajets à venir (cause `DRIVER_SUSPENDED`). Une suspension déjà en cours garde sa date d'origine.
   */
  async setSuspended(adminId: string, driverId: string, suspended: boolean, reason?: string) {
    const exists = await this.prisma.driver.findUnique({ where: { userId: driverId }, select: { userId: true, suspended: true, suspendedAt: true } });
    if (!exists) throw new NotFoundException();
    const motif = reason?.trim() || null;
    const updated = await this.prisma.driver.update({
      where: { userId: driverId },
      data: suspended
        ? { suspended: true, suspendedFor: 'ADMIN', suspendedAt: exists.suspended ? (exists.suspendedAt ?? new Date()) : new Date(), suspensionReason: motif }
        : { suspended: false, suspendedFor: null, suspendedAt: null, suspensionReason: null },
      select: { userId: true, suspended: true, suspendedFor: true },
    });
    // Suspension : les trajets à venir sont annulés, passagers prévenus (recherche d'un remplacement, sinon remboursés).
    // Une réactivation ne ressuscite pas les trajets annulés : le conducteur publie de nouveau.
    const bilan = suspended && this.trips ? await this.trips.cancelUpcomingForDriver(driverId, 'DRIVER_UNAVAILABLE', 'DRIVER_SUSPENDED') : null;
    if (bilan?.cancelled) {
      await this.prisma.notification.create({
        data: { userId: driverId, channel: 'PUSH', type: 'DRIVER_TRIPS_CANCELLED', payload: { cancelled: bilan.cancelled }, dedupeKey: `driver-trips-cancelled:${driverId}:${Date.now()}` },
      });
    }
    await this.audit.record(adminId, suspended ? 'DRIVER_SUSPENDED' : 'DRIVER_REACTIVATED', { type: 'Driver', id: driverId }, {
      reason: reason ?? null,
      ...(bilan ? { cancelledTrips: bilan.cancelled, notifiedBookings: bilan.notified, searching: bilan.searching, failedTrips: bilan.failed, refundedPassengers: bilan.refundedPassengers, refundedXof: bilan.refundedXof } : {}),
    });
    return {
      ...updated,
      ...(bilan
        ? {
            // Forme historique…
            cancelledTrips: bilan.cancelled,
            notifiedBookings: bilan.notified,
            searching: bilan.searching,
            failedTrips: bilan.failed,
            // … et bilan de la spécification de l'étape 8 (mêmes valeurs, noms du contrat M7).
            cancelled: bilan.cancelled,
            notified: bilan.notified,
            failed: bilan.failed,
            refundedPassengers: bilan.refundedPassengers,
          }
        : {}),
    };
  }
}
