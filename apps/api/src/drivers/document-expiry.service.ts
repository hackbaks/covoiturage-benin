import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { CancelCause, VerificationStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { causeOfSuspension } from '../trips/trip-cancellation';
import { TripsService } from '../trips/trips.service';
import { DocumentRequirements, vehicleDocumentIssues } from './document-requirements';
import { REQUIRED_DOCUMENT_TYPES } from './eligibility';
import type { Env } from '../config/env';

/** Tâche quotidienne : alerte avant expiration, suspension quand une pièce obligatoire expire. */
@Injectable()
export class DocumentExpiryService {
  private readonly logger = new Logger(DocumentExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    @Optional() private readonly settings?: SettingsService,
    @Optional() private readonly trips?: TripsService,
  ) {}

  @Cron('0 3 * * *', { timeZone: 'Africa/Porto-Novo' })
  async run() {
    const warned = await this.warnExpiringSoon();
    const suspended = await this.suspendExpired();
    const reminded = await this.notifyBlockedVehicles();
    const caughtUp = await this.cancelTripsOfSuspendedDrivers();
    this.logger.log(`Pièces : ${warned} alertes, ${suspended} conducteurs suspendus, ${reminded} rappels de pièces de véhicule, ${caughtUp} trajets de conducteurs suspendus annulés`);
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
        data: { suspended: true, suspendedFor: 'DOCUMENT_EXPIRED', suspendedAt: now, suspensionReason: null, verificationStatus: VerificationStatus.TO_COMPLETE },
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
    // La suspension annule les trajets à venir : passagers prévenus, remplacement proposé ou remboursement.
    for (const id of ids) await this.cancelTripsAndTell(id, 'DRIVER_AUTO_SUSPENDED_EXPIRED_DOCUMENT', 'DOCUMENT_EXPIRED');
    return ids.length;
  }

  /** Annule les trajets à venir d'un conducteur suspendu, prévient le conducteur et consigne le bilan. Renvoie le nombre de trajets annulés. */
  private async cancelTripsAndTell(driverId: string, cause: string, cancelCause: CancelCause): Promise<number> {
    if (!this.trips) return 0;
    const bilan = await this.trips.cancelUpcomingForDriver(driverId, 'DRIVER_UNAVAILABLE', cancelCause);
    if (bilan.cancelled || bilan.failed.length) {
      await this.prisma.auditLog.create({
        data: {
          actorId: null, action: 'DRIVER_TRIPS_CANCELLED', targetType: 'Driver', targetId: driverId,
          metadata: { cause, cancelledTrips: bilan.cancelled, notifiedBookings: bilan.notified, searching: bilan.searching, failedTrips: bilan.failed, refundedPassengers: bilan.refundedPassengers, refundedXof: bilan.refundedXof },
        },
      });
    }
    if (bilan.cancelled) {
      await this.prisma.notification.createMany({
        data: [{ userId: driverId, channel: 'PUSH' as const, type: 'DRIVER_TRIPS_CANCELLED', payload: { cancelled: bilan.cancelled }, dedupeKey: `driver-trips-cancelled:${driverId}:${Date.now()}` }],
        skipDuplicates: true,
      });
    }
    return bilan.cancelled;
  }

  /**
   * Rattrapage quotidien : un conducteur suspendu ne doit plus avoir de trajet publié. Reprend les trajets dont l'annulation
   * a échoué, et ceux de conducteurs suspendus avant l'entrée en vigueur de la règle.
   */
  async cancelTripsOfSuspendedDrivers(limit = 100): Promise<number> {
    if (!this.trips) return 0;
    const rows = await this.prisma.trip.findMany({
      where: { status: 'SCHEDULED', driver: { suspended: true } },
      select: { driverId: true, driver: { select: { suspendedFor: true } } },
      distinct: ['driverId'],
      take: limit,
    });
    let cancelled = 0;
    // La cause de la suspension en cours (administrateur ou pièce expirée) devient celle de l'annulation.
    for (const r of rows) cancelled += await this.cancelTripsAndTell(r.driverId, 'CATCH_UP', causeOfSuspension(r.driver.suspendedFor));
    return cancelled;
  }

  /**
   * Rappel hebdomadaire aux conducteurs approuvés dont un véhicule actif ne peut pas servir à publier (carte grise ou
   * assurance manquante, refusée, expirée ou pas encore vérifiée). C'est l'avertissement du blocage immédiat : une
   * notification par véhicule et par semaine, jusqu'à ce que les pièces soient en règle.
   */
  async notifyBlockedVehicles(now = new Date()): Promise<number> {
    if (!this.settings) return 0;
    const week = Math.floor(now.getTime() / (7 * 86_400_000));
    const requirements = new Map<string, DocumentRequirements>();
    let notified = 0;
    let cursor: string | undefined;
    for (;;) {
      const drivers = await this.prisma.driver.findMany({
        where: { verificationStatus: VerificationStatus.VERIFIED, suspended: false, vehicles: { some: { active: true } }, user: { status: 'ACTIVE' } },
        select: {
          userId: true,
          user: { select: { countryId: true } },
          vehicles: { where: { active: true }, select: { id: true, plate: true } },
          documents: { select: { type: true, expiresAt: true, status: true, vehicleId: true } },
        },
        orderBy: { userId: 'asc' },
        take: 200,
        ...(cursor ? { skip: 1, cursor: { userId: cursor } } : {}),
      });
      if (!drivers.length) break;
      cursor = drivers[drivers.length - 1].userId;
      for (const d of drivers) {
        let req = requirements.get(d.user.countryId);
        if (!req) requirements.set(d.user.countryId, (req = await this.settings.documentRequirements(d.user.countryId)));
        for (const v of d.vehicles) {
          const reasons = vehicleDocumentIssues(v, d.documents, req, now);
          if (!reasons.length) continue;
          const res = await this.prisma.notification.createMany({
            data: [{ userId: d.userId, channel: 'PUSH' as const, type: 'VEHICLE_DOCUMENTS_REQUIRED', payload: { vehicleId: v.id, plate: v.plate, reasons }, dedupeKey: `vehicle-docs:${v.id}:${week}` }],
            skipDuplicates: true,
          });
          notified += res.count;
        }
      }
    }
    return notified;
  }
}
