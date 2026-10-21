import { Injectable } from '@nestjs/common';
import { CancelCause, DocumentType, Prisma, VerificationStatus } from '@prisma/client';
import { DocumentRequirements, VehicleDocumentState, documentStateOf, vehicleDocumentProblems } from '../drivers/document-requirements';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CANCELLATION_REFUND_WHERE, SUSPENSION_CAUSES } from '../trips/trip-cancellation';
import { maskPhoneForStaff } from './phone-mask';

export const DEFAULT_QUEUE_PAGE = 20;
export const MAX_QUEUE_PAGE = 100;
/** Fenêtre du compteur « pièces qui expirent bientôt » du tableau de bord. */
export const EXPIRING_SOON_DAYS = 30;

/** Issues d'un trajet annulé par suspension, pour filtrer la file (`failed` = échecs à reprendre). */
export const SUSPENSION_OUTCOMES = ['failed', 'searching', 'transferred', 'refunded'] as const;
export type SuspensionOutcome = (typeof SUSPENSION_OUTCOMES)[number];

const OPEN_REPLACEMENT = ['SEARCHING', 'OFFERED'] as const;
/** Réservations annulées par la suspension (par opposition à une annulation isolée). */
const CANCELLED_BY_SUSPENSION: Prisma.BookingWhereInput = { status: 'CANCELLED', cancelCause: { in: [...SUSPENSION_CAUSES] } };
/** Paiement dont un remboursement dû à l'annulation a le statut donné. */
const refundIs = (status: 'FAILED' | 'PENDING' | 'DONE'): Prisma.BookingWhereInput => ({
  payments: { some: { refunds: { some: { AND: [CANCELLATION_REFUND_WHERE, { status }] } } } },
});

export interface PageInput {
  take?: number;
  skip?: number;
}

export const clampQueuePage = (q: PageInput) => ({
  take: Math.min(Math.max(q.take ?? DEFAULT_QUEUE_PAGE, 1), MAX_QUEUE_PAGE),
  skip: Math.max(q.skip ?? 0, 0),
});

const fullName = (u: { firstName: string | null; lastName: string | null; phone: string }) =>
  [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || maskPhoneForStaff(u.phone);

export interface BlockedVehicle {
  driverId: string;
  driverName: string;
  driverPhone: string;
  vehicleId: string;
  plate: string;
  reasons: { type: DocumentType; state: VehicleDocumentState }[];
  since: string | null;
}

/** Files de travail et compteurs du back-office pour la vérification des pièces et la suspension. */
@Injectable()
export class AdminQueuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  // ------------------------------------------------------------- A11 : pièces en attente

  private pendingDocumentsWhere(q: { countryId?: string; type?: DocumentType }): Prisma.DriverDocumentWhereInput {
    return {
      status: { in: [VerificationStatus.SUBMITTED, VerificationStatus.UNDER_REVIEW] },
      driver: { user: { status: { not: 'DELETED' }, ...(q.countryId ? { countryId: q.countryId } : {}) } },
      ...(q.type ? { type: q.type } : {}),
    };
  }

  /** Pièces (conducteur et véhicule) à examiner, de la plus ancienne à la plus récente. */
  async pendingDocuments(q: PageInput & { countryId?: string; type?: DocumentType }) {
    const where = this.pendingDocumentsWhere(q);
    const [rows, total] = await Promise.all([
      this.prisma.driverDocument.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        ...clampQueuePage(q),
        select: {
          id: true, type: true, vehicleId: true, driverId: true, createdAt: true, expiresAt: true,
          driver: { select: { user: { select: { firstName: true, lastName: true, phone: true, countryId: true } } } },
        },
      }),
      this.prisma.driverDocument.count({ where }),
    ]);
    const plates = await this.platesOf(rows.map((r) => r.vehicleId));
    return {
      items: rows.map((r) => ({
        id: r.id,
        type: r.type,
        vehicleId: r.vehicleId,
        plate: r.vehicleId ? (plates.get(r.vehicleId) ?? null) : null,
        driverId: r.driverId,
        driverName: fullName(r.driver.user),
        countryId: r.driver.user.countryId,
        createdAt: r.createdAt,
        expiresAt: r.expiresAt,
      })),
      total,
    };
  }

  private async platesOf(vehicleIds: readonly (string | null)[]): Promise<Map<string, string>> {
    const ids = [...new Set(vehicleIds.filter((v): v is string => !!v))];
    if (!ids.length) return new Map();
    const vehicles = await this.prisma.vehicle.findMany({ where: { id: { in: ids } }, select: { id: true, plate: true } });
    return new Map(vehicles.map((v) => [v.id, v.plate]));
  }

  // ------------------------------------------------------------- A12 : véhicules bloqués

  /**
   * Tous les véhicules actifs qui ne remplissent pas les pièces exigées de leur pays, pour les conducteurs approuvés et en
   * activité (les autres n'ont pas fini leur dossier : ils ne sont pas « bloqués »). Même règle que la publication
   * (`vehicleDocumentProblems`, base de `evaluateVehicles`). Du plus ancien blocage au plus récent.
   */
  async allBlockedVehicles(now = new Date()): Promise<{ vehicles: BlockedVehicle[]; blockedDrivers: number }> {
    const requirements = new Map<string, DocumentRequirements>();
    const vehicles: BlockedVehicle[] = [];
    let blockedDrivers = 0;
    let cursor: string | undefined;
    for (;;) {
      const drivers = await this.prisma.driver.findMany({
        where: { verificationStatus: VerificationStatus.VERIFIED, suspended: false, vehicles: { some: { active: true } }, user: { status: 'ACTIVE' } },
        select: {
          userId: true,
          user: { select: { firstName: true, lastName: true, phone: true, countryId: true } },
          vehicles: { where: { active: true }, select: { id: true, plate: true, createdAt: true } },
          documents: { select: { type: true, expiresAt: true, status: true, vehicleId: true, createdAt: true } },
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
        let blocked = 0;
        for (const v of d.vehicles) {
          const problems = vehicleDocumentProblems(v, d.documents, req, now);
          if (!problems.length) continue;
          blocked++;
          // Bloqué depuis le plus ancien des défauts en cours ; une pièce manquante date au plus tard de l'ajout du véhicule.
          const starts = problems.map((p) => (p.kind === 'MISSING' ? v.createdAt : p.since)).filter((x): x is Date => !!x);
          const since = starts.length ? new Date(Math.min(...starts.map((x) => x.getTime()))) : null;
          vehicles.push({
            driverId: d.userId,
            driverName: fullName(d.user),
            driverPhone: maskPhoneForStaff(d.user.phone),
            vehicleId: v.id,
            plate: v.plate,
            reasons: problems.map((p) => ({ type: p.type, state: documentStateOf(p.kind) })),
            since: since?.toISOString() ?? null,
          });
        }
        // Conducteur bloqué : tous ses véhicules actifs le sont (il ne peut plus publier du tout).
        if (blocked > 0 && blocked === d.vehicles.length) blockedDrivers++;
      }
    }
    vehicles.sort((a, b) => (a.since ?? '9').localeCompare(b.since ?? '9') || a.plate.localeCompare(b.plate));
    return { vehicles, blockedDrivers };
  }

  async blockedVehicles(q: PageInput, now = new Date()) {
    const { take, skip } = clampQueuePage(q);
    const { vehicles } = await this.allBlockedVehicles(now);
    return { items: vehicles.slice(skip, skip + take), total: vehicles.length };
  }

  // --------------------------------------------- A13 : trajets annulés par une suspension

  private outcomeWhere(outcome: SuspensionOutcome): Prisma.BookingWhereInput {
    switch (outcome) {
      case 'failed': return refundIs('FAILED');
      case 'refunded': return { OR: [refundIs('PENDING'), refundIs('DONE')] };
      case 'searching': return { replacementCase: { status: { in: [...OPEN_REPLACEMENT] } } };
      case 'transferred': return { replacementCase: { status: 'TRANSFERRED' } };
    }
  }

  /**
   * Trajets annulés à cause d'une suspension (administrateur ou pièce expirée), du plus récent au plus ancien, avec le sort de
   * leurs passagers : `transferred` (replacés sur un autre trajet), `refunded` (remboursement en cours ou fait),
   * `searching` (remplacement en recherche), `failed` (remboursement échoué, à reprendre à la main). Un passager qui n'avait
   * rien payé n'entre dans aucune de ces catégories.
   */
  async suspensionCancelledTrips(q: PageInput & { outcome?: SuspensionOutcome }) {
    const where: Prisma.TripWhereInput = {
      cancelReason: { in: [...SUSPENSION_CAUSES] },
      ...(q.outcome ? { bookings: { some: { AND: [CANCELLED_BY_SUSPENSION, this.outcomeWhere(q.outcome)] } } } : {}),
    };
    const [trips, total] = await Promise.all([
      this.prisma.trip.findMany({
        where,
        orderBy: [{ cancelledAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
        ...clampQueuePage(q),
        select: {
          id: true, cancelledAt: true, cancelReason: true, driverId: true, originLabel: true, destinationLabel: true, departureAt: true,
          driver: { select: { user: { select: { firstName: true, lastName: true, phone: true } } } },
          bookings: {
            where: CANCELLED_BY_SUSPENSION,
            select: {
              replacementCase: { select: { status: true } },
              payments: { select: { refunds: { where: CANCELLATION_REFUND_WHERE, select: { status: true } } } },
            },
          },
        },
      }),
      this.prisma.trip.count({ where }),
    ]);
    return {
      items: trips.map((t) => {
        const replacement = { transferred: 0, refunded: 0, searching: 0, failed: 0 };
        for (const b of t.bookings) {
          const status = b.replacementCase?.status;
          if (status === 'TRANSFERRED') replacement.transferred++;
          if (status === 'SEARCHING' || status === 'OFFERED') replacement.searching++;
          const refunds = b.payments.flatMap((p) => p.refunds);
          if (refunds.some((r) => r.status === 'FAILED')) replacement.failed++;
          if (refunds.some((r) => r.status !== 'FAILED')) replacement.refunded++;
        }
        return {
          tripId: t.id,
          cancelledAt: t.cancelledAt,
          cause: t.cancelReason as CancelCause,
          driverId: t.driverId,
          driverName: fullName(t.driver.user),
          originLabel: t.originLabel,
          destinationLabel: t.destinationLabel,
          departureAt: t.departureAt,
          bookings: t.bookings.length,
          replacement,
        };
      }),
      total,
    };
  }

  // ----------------------------------------------------- A22 : compteurs de vérification

  async verificationDashboard(now = new Date()) {
    const soon = new Date(now.getTime() + EXPIRING_SOON_DAYS * 86_400_000);
    const [pendingDocuments, documentsExpiringIn30Days, blocked] = await Promise.all([
      this.prisma.driverDocument.count({ where: this.pendingDocumentsWhere({}) }),
      this.prisma.driverDocument.count({
        where: { expiresAt: { gt: now, lte: soon }, status: { not: VerificationStatus.REJECTED }, driver: { user: { status: { not: 'DELETED' } } } },
      }),
      this.allBlockedVehicles(now),
    ]);
    return { pendingDocuments, blockedDrivers: blocked.blockedDrivers, blockedVehicles: blocked.vehicles.length, documentsExpiringIn30Days };
  }
}
