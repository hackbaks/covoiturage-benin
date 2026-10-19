import { HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TripStatus } from '@prisma/client';
import { aggregatePaymentStatus } from '../payments/payment-summary';
import { PrismaService } from '../prisma/prisma.service';
import { TripsService } from '../trips/trips.service';
import { AuditService } from './audit.service';
import { toCsv } from './csv';
import { maskPhoneForStaff } from './phone-mask';

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);
const ratio = (num: number, den: number) => (den > 0 ? Math.round((num / den) * 1000) / 1000 : null);
const MAX_EXPORT_ROWS = 50_000;
/** L'export des utilisateurs (données personnelles) est limité à un par heure et par administrateur. */
const USERS_EXPORT_WINDOW_MS = 3_600_000;

@Injectable()
export class AdminInsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly trips: TripsService,
  ) {}

  /**
   * Indicateurs de pilotage sur une période. Définitions (cahier des charges, section 17) :
   *  - taux de matching : recherches ayant au moins un résultat / recherches ;
   *  - taux de demande : demandes de réservation / recherches avec résultat ;
   *  - taux d'acceptation : acceptées / (acceptées + refusées + expirées) ;
   *  - taux d'annulation : annulées / demandes ;
   *  - taux de réalisation : trajets effectués / réservations acceptées dont le départ est passé.
   * Un taux sans dénominateur vaut `null` (et non 0) : « pas de données » n'est pas « zéro ».
   */
  async stats(days = 30, now = new Date()) {
    days = clamp(days, 1, 365);
    const from = new Date(now.getTime() - days * 86_400_000);
    const inPeriod = { gte: from };

    const [
      usersTotal, usersNew, activeUsers, driversVerified, driversPending, driversSuspended,
      tripsPublished, tripsByStatus,
      searches, searchesWithResults,
      requested, accepted, rejected, expired, cancelled, completed, acceptedPast,
      openReports, openEmergencies, openFlags, pendingComments, driversToVerify,
    ] = await Promise.all([
      this.prisma.user.count({ where: { status: { not: 'DELETED' } } }),
      this.prisma.user.count({ where: { createdAt: inPeriod } }),
      this.prisma.authSession.findMany({ where: { createdAt: inPeriod }, distinct: ['userId'], select: { userId: true } }).then((r) => r.length),
      this.prisma.driver.count({ where: { verificationStatus: 'VERIFIED', suspended: false } }),
      this.prisma.driver.count({ where: { verificationStatus: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
      this.prisma.driver.count({ where: { suspended: true } }),
      this.prisma.trip.count({ where: { createdAt: inPeriod } }),
      this.prisma.trip.groupBy({ by: ['status'], where: { createdAt: inPeriod }, _count: true }),
      this.prisma.searchEvent.count({ where: { createdAt: inPeriod } }),
      this.prisma.searchEvent.count({ where: { createdAt: inPeriod, resultCount: { gt: 0 } } }),
      this.prisma.booking.count({ where: { createdAt: inPeriod } }),
      this.prisma.bookingEvent.count({ where: { type: 'ACCEPTED', createdAt: inPeriod } }),
      this.prisma.bookingEvent.count({ where: { type: 'REJECTED', createdAt: inPeriod } }),
      this.prisma.bookingEvent.count({ where: { type: 'EXPIRED', createdAt: inPeriod } }),
      this.prisma.booking.count({ where: { createdAt: inPeriod, status: 'CANCELLED' } }),
      this.prisma.booking.count({ where: { completedAt: inPeriod } }),
      this.prisma.booking.count({ where: { status: 'ACCEPTED', trip: { departureAt: { gte: from, lt: now } } } }),
      this.prisma.report.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
      this.prisma.emergencyEvent.count({ where: { handled: false } }),
      this.prisma.abuseFlag.count({ where: { status: 'OPEN' } }),
      this.prisma.review.count({ where: { moderated: false, comment: { not: null } } }),
      this.prisma.driver.count({ where: { verificationStatus: { in: ['SUBMITTED', 'UNDER_REVIEW'] } } }),
    ]);

    return {
      period: { days, from },
      users: { total: usersTotal, new: usersNew, active: activeUsers },
      drivers: { verified: driversVerified, pending: driversPending, suspended: driversSuspended },
      trips: { published: tripsPublished, byStatus: Object.fromEntries(tripsByStatus.map((r) => [r.status, r._count])) },
      bookings: { requested, accepted, rejected, expired, cancelled, completed },
      rates: {
        matching: ratio(searchesWithResults, searches),
        request: ratio(requested, searchesWithResults),
        acceptance: ratio(accepted, accepted + rejected + expired),
        cancellation: ratio(cancelled, requested),
        completion: ratio(completed, acceptedPast),
      },
      searches: { total: searches, withResults: searchesWithResults },
      queues: { openReports, openEmergencies, openAbuseFlags: openFlags, pendingComments, driversToVerify },
    };
  }

  // ------------------------------------------------------------------ trajets

  async listTrips(q: { status?: TripStatus; driverId?: string; from?: Date; to?: Date; take?: number; skip?: number }) {
    const where: Prisma.TripWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.driverId ? { driverId: q.driverId } : {}),
      ...(q.from || q.to ? { departureAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.trip.findMany({
        where, orderBy: { departureAt: 'desc' }, take: clamp(q.take ?? 50, 1, 100), skip: Math.max(q.skip ?? 0, 0),
        select: {
          id: true, originLabel: true, destinationLabel: true, departureAt: true, status: true, seatsTotal: true, seatsAvailable: true, fareXof: true,
          driver: { select: { userId: true, user: { select: { firstName: true } } } },
          _count: { select: { bookings: true } },
          bookings: { select: { payments: { select: { status: true }, orderBy: { createdAt: 'desc' }, take: 1 } } },
        },
      }),
      this.prisma.trip.count({ where }),
    ]);
    // Statut de paiement du trajet : le plus préoccupant parmi les dernières tentatives de ses réservations.
    return {
      items: items.map(({ bookings, ...trip }) => ({ ...trip, paymentStatus: aggregatePaymentStatus(bookings.flatMap((b) => b.payments.map((p) => p.status))) })),
      total,
    };
  }

  async tripDetail(id: string) {
    const trip = await this.prisma.trip.findUnique({
      where: { id },
      include: {
        vehicle: { select: { brand: true, model: true, color: true, plate: true } },
        bookings: {
          select: {
            id: true, status: true, seats: true, createdAt: true, passenger: { select: { id: true, firstName: true } },
            payments: { select: { status: true }, orderBy: { createdAt: 'desc' }, take: 1 },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!trip) throw new NotFoundException();
    const bookings = trip.bookings.map(({ payments, ...b }) => ({ ...b, paymentStatus: payments[0]?.status ?? null }));
    return { ...trip, bookings, paymentStatus: aggregatePaymentStatus(bookings.flatMap((b) => (b.paymentStatus ? [b.paymentStatus] : []))), coords: await this.trips.coords(id) };
  }

  /** Annulation par l'administration : mêmes effets que l'annulation par le conducteur (places, notifications). */
  async cancelTrip(adminId: string, id: string, reason: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id }, select: { driverId: true } });
    if (!trip) throw new NotFoundException();
    const res = await this.trips.cancel(trip.driverId, id);
    await this.audit.record(adminId, 'TRIP_CANCELLED_BY_ADMIN', { type: 'Trip', id }, { reason });
    return res;
  }

  // ----------------------------------------------------------------- journal

  auditLogs(q: { actorId?: string; action?: string; before?: Date; take?: number }) {
    return this.prisma.auditLog.findMany({
      where: {
        ...(q.actorId ? { actorId: q.actorId } : {}),
        ...(q.action ? { action: { contains: q.action, mode: 'insensitive' } } : {}),
        ...(q.before ? { createdAt: { lt: q.before } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: clamp(q.take ?? 100, 1, 200),
    });
  }

  // ----------------------------------------------------------------- exports

  /** Exports limités aux colonnes nécessaires : jamais de pièces, de positions ni de messages. */
  async exportCsv(adminId: string, kind: 'users' | 'trips' | 'bookings'): Promise<string> {
    let csv: string;
    let rowCount: number;
    if (kind === 'users') {
      const recent = await this.prisma.auditLog.count({
        where: { actorId: adminId, action: 'EXPORT', targetId: 'users', createdAt: { gte: new Date(Date.now() - USERS_EXPORT_WINDOW_MS) } },
      });
      if (recent > 0) throw new HttpException("Un seul export des utilisateurs par heure. Réessayez plus tard.", HttpStatus.TOO_MANY_REQUESTS);
      const rows = await this.prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: MAX_EXPORT_ROWS, select: { id: true, phone: true, firstName: true, status: true, createdAt: true } });
      csv = toCsv(['id', 'phone', 'firstName', 'status', 'createdAt'], rows.map((r) => ({ ...r, phone: maskPhoneForStaff(r.phone) })));
      rowCount = rows.length;
    } else if (kind === 'trips') {
      const rows = await this.prisma.trip.findMany({
        orderBy: { createdAt: 'desc' }, take: MAX_EXPORT_ROWS,
        select: { id: true, driverId: true, originLabel: true, destinationLabel: true, departureAt: true, status: true, seatsTotal: true, seatsAvailable: true, fareXof: true, createdAt: true },
      });
      csv = toCsv(['id', 'driverId', 'originLabel', 'destinationLabel', 'departureAt', 'status', 'seatsTotal', 'seatsAvailable', 'fareXof', 'createdAt'], rows);
      rowCount = rows.length;
    } else {
      const rows = await this.prisma.booking.findMany({
        orderBy: { createdAt: 'desc' }, take: MAX_EXPORT_ROWS,
        select: { id: true, tripId: true, passengerId: true, seats: true, status: true, cancelledBy: true, createdAt: true, completedAt: true },
      });
      csv = toCsv(['id', 'tripId', 'passengerId', 'seats', 'status', 'cancelledBy', 'createdAt', 'completedAt'], rows);
      rowCount = rows.length;
    }
    await this.audit.record(adminId, 'EXPORT', { type: 'Export', id: kind }, { rows: rowCount });
    return csv;
  }
}
