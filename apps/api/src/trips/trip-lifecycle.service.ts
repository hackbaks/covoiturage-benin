import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CancelCause, Prisma, TripStatus } from '@prisma/client';
import { earningsByTrip, noEarnings } from '../payments/payment-summary';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { validateFare } from './fare';
import { NO_REFUNDS, refundsByTrip } from './trip-cancellation';
import { cutoff, isArchivable, isDeletable, isFull, withDerived } from './trip-rules';
import { TripsService } from './trips.service';

export type TripScope = 'past' | 'current' | 'upcoming';

export interface TripListQuery {
  scope?: TripScope;
  status?: TripStatus;
  /** Causes d'annulation retenues (OU) ; absent = pas de filtre. */
  cancelReason?: CancelCause[];
  from?: Date;
  to?: Date;
  take?: number;
  skip?: number;
}

const ACTIVE_BOOKING: Prisma.BookingWhereInput = { status: { in: ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'] } };
export const MAX_PAGE = 50;
const DEFAULT_PAGE = 20;

/** Filtre « passé / en cours / à venir » commun à la liste et à l'historique du conducteur. */
export function scopeWhere(scope: TripScope | undefined, now: Date): Prisma.TripWhereInput | undefined {
  if (scope === 'current') return { status: 'IN_PROGRESS' };
  if (scope === 'past') {
    return { OR: [{ status: { in: ['COMPLETED', 'CANCELLED', 'ARCHIVED'] } }, { departureAt: { lt: now }, status: { in: ['SCHEDULED', 'DRAFT'] } }] };
  }
  if (scope === 'upcoming') return { status: { in: ['DRAFT', 'SCHEDULED'] }, departureAt: { gte: now } };
  return undefined;
}

export function clampPage(take?: number, skip?: number) {
  return { take: Math.min(Math.max(take ?? DEFAULT_PAGE, 1), MAX_PAGE), skip: Math.max(skip ?? 0, 0) };
}

@Injectable()
export class TripLifecycleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly trips: TripsService,
    private readonly settings: SettingsService,
  ) {}

  private async owned(userId: string, tripId: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== userId) throw new NotFoundException();
    return trip;
  }

  /** Brouillon vers publié : validations complètes (dossier, véhicule actif, date, prix, plafond). */
  async publish(userId: string, tripId: string) {
    const trip = await this.owned(userId, tripId);
    if (trip.status !== 'DRAFT') throw new ConflictException("Ce trajet n'est pas un brouillon");

    const driver = await this.trips.assertCanPublish(userId);
    const vehicle = driver.vehicles.find((v) => v.id === trip.vehicleId);
    if (!vehicle) throw new BadRequestException('Véhicule introuvable');
    if (trip.seatsTotal > vehicle.seats) throw new BadRequestException(`Ce véhicule offre ${vehicle.seats} place(s) passager`);
    await this.trips.assertVehicleActive(trip.vehicleId, trip.countryId);
    this.trips.assertPublishable(trip.departureAt, trip.flexibleUntil);
    if (trip.fareXof === null) throw new BadRequestException('Indiquez le prix par passager avant de publier');
    const fareError = validateFare(trip.fareXof);
    if (fareError) throw new BadRequestException(fareError);
    await this.trips.assertUnderPublicationLimit(userId, tripId, trip.countryId);
    const corridorId = await this.trips.resolveCorridorForPublication(tripId, trip.countryId);
    await this.trips.assertFareWithinCap({ countryId: trip.countryId, corridorId, distanceM: await this.trips.tripDistanceM(tripId), fareXof: trip.fareXof });

    const res = await this.prisma.trip.updateMany({ where: { id: tripId, driverId: userId, status: 'DRAFT' }, data: { status: 'SCHEDULED', corridorId } });
    if (res.count !== 1) throw new ConflictException('Ce trajet a déjà été publié');
    return this.trips.detail(tripId, userId);
  }

  /**
   * Suppression : brouillon ou trajet publié sans réservation active. Sans aucune réservation, le trajet est
   * effacé ; avec seulement des réservations terminées (refusées, annulées, expirées), il est archivé.
   */
  async remove(userId: string, tripId: string) {
    const trip = await this.owned(userId, tripId);
    if (!isDeletable(trip.status)) throw new ConflictException('Seul un brouillon ou un trajet publié peut être supprimé');
    if (await this.prisma.booking.count({ where: { tripId, ...ACTIVE_BOOKING } })) {
      throw new ConflictException('Des réservations sont en cours : annulez le trajet plutôt que de le supprimer');
    }
    try {
      const deleted = await this.prisma.trip.deleteMany({ where: { id: tripId, driverId: userId, status: { in: ['DRAFT', 'SCHEDULED'] }, bookings: { none: {} } } });
      if (deleted.count === 1) return { deleted: true, archived: false };
      const archived = await this.prisma.trip.updateMany({
        where: { id: tripId, driverId: userId, status: { in: ['DRAFT', 'SCHEDULED'] }, bookings: { none: ACTIVE_BOOKING } },
        data: { status: 'ARCHIVED', archivedAt: new Date() },
      });
      if (archived.count === 1) return { deleted: true, archived: true };
    } catch (e) {
      // Une réservation créée entre-temps empêche l'effacement (clé étrangère).
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003')) throw e;
    }
    throw new ConflictException("Une réservation vient d'être créée : le trajet ne peut plus être supprimé");
  }

  async archive(userId: string, tripId: string, now = new Date()) {
    const trip = await this.owned(userId, tripId);
    if (trip.status === 'ARCHIVED') return { archived: true };
    if (!isArchivable(trip, now)) throw new ConflictException('Seul un trajet terminé, annulé ou passé peut être archivé');
    // Un trajet terminé ou annulé garde ses réservations (historique) ; un trajet seulement « passé » ne doit plus en avoir d'actives.
    const finished = trip.status === 'COMPLETED' || trip.status === 'CANCELLED';
    const res = await this.prisma.trip.updateMany({
      where: { id: tripId, driverId: userId, status: trip.status, ...(finished ? {} : { bookings: { none: ACTIVE_BOOKING } }) },
      data: { status: 'ARCHIVED', archivedAt: now },
    });
    if (res.count !== 1) throw new ConflictException('Des réservations sont encore actives sur ce trajet');
    return { archived: true };
  }

  /** « Mes trajets » : brouillons compris, archives seulement sur demande. */
  async list(userId: string, q: TripListQuery, now = new Date()) {
    const where = this.where(userId, q, now, q.status ? undefined : { status: { not: 'ARCHIVED' as const } });
    const page = clampPage(q.take, q.skip);
    const [items, total] = await Promise.all([
      this.prisma.trip.findMany({ where, orderBy: { departureAt: 'desc' }, ...page }),
      this.prisma.trip.count({ where }),
    ]);
    const refunds = await this.cancellationRefunds(items);
    return { total, ...page, items: items.map((t) => ({ ...withDerived(t, now), ...(refunds.get(t.id) ?? NO_REFUNDS) })) };
  }

  /** Passagers remboursés et montant, pour les trajets annulés de la page (les autres n'ont rien remboursé). */
  private cancellationRefunds(trips: readonly { id: string; cancelReason: unknown; cancelledAt: Date | null; status: TripStatus }[]) {
    const cancelled = trips.filter((t) => t.status === 'CANCELLED' || t.cancelReason !== null || t.cancelledAt !== null);
    return refundsByTrip(this.prisma, cancelled.map((t) => t.id));
  }

  /** Historique du conducteur (12.1) : trajets publiés avec nombre de passagers. Les revenus viennent des paiements. */
  async history(userId: string, q: TripListQuery, now = new Date()) {
    const where = this.where(userId, q, now, q.status ? undefined : { status: { not: 'DRAFT' as const } });
    const page = clampPage(q.take, q.skip);
    const [trips, total] = await Promise.all([
      this.prisma.trip.findMany({
        where,
        orderBy: { departureAt: 'desc' },
        ...page,
        select: {
          id: true, originLabel: true, destinationLabel: true, departureAt: true, status: true, seatsTotal: true,
          seatsAvailable: true, fareXof: true, archivedAt: true, cancelReason: true, cancelledAt: true, vehicle: { select: { brand: true, model: true, color: true } },
        },
      }),
      this.prisma.trip.count({ where }),
    ]);
    const groups = await this.prisma.booking.groupBy({
      by: ['tripId', 'status'],
      where: { tripId: { in: trips.map((t) => t.id) } },
      _count: true,
      _sum: { seats: true },
    });
    // Revenus : toujours lus dans les paiements et leurs reversements, jamais déduits du prix affiché.
    const payments = await this.prisma.payment.findMany({
      where: { booking: { tripId: { in: trips.map((t) => t.id) } } },
      select: { status: true, driverNetXof: true, booking: { select: { tripId: true } }, payout: { select: { status: true, amountXof: true } } },
    });
    const refunds = await this.cancellationRefunds(trips);
    const earnings = earningsByTrip(payments.map((p) => ({ status: p.status, driverNetXof: p.driverNetXof, tripId: p.booking.tripId, payout: p.payout })));
    const items = trips.map((t) => {
      const mine = groups.filter((g) => g.tripId === t.id);
      const accepted = mine.find((g) => g.status === 'ACCEPTED');
      return {
        ...withDerived(t, now),
        passengerCount: accepted?._count ?? 0,
        seatsBooked: accepted?._sum.seats ?? 0,
        pendingRequests: mine.find((g) => g.status === 'PENDING')?._count ?? 0,
        earnings: earnings.get(t.id) ?? noEarnings(),
        ...(refunds.get(t.id) ?? NO_REFUNDS),
      };
    });
    return { total, ...page, items };
  }

  private where(userId: string, q: TripListQuery, now: Date, extra?: Prisma.TripWhereInput): Prisma.TripWhereInput {
    const range: Prisma.DateTimeFilter | undefined = q.from || q.to ? { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } : undefined;
    return {
      AND: [
        { driverId: userId },
        ...(q.status ? [{ status: q.status }] : []),
        ...(q.cancelReason?.length ? [{ cancelReason: { in: q.cancelReason } }] : []),
        ...(range ? [{ departureAt: range }] : []),
        ...[scopeWhere(q.scope, now), extra].filter((x): x is Prisma.TripWhereInput => x !== undefined),
      ],
    };
  }

  /** Lecture légère, mise en cache courte côté client : places restantes et réservabilité (8.3). */
  async availableSeats(tripId: string, viewerId: string, now = new Date()) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: { driverId: true, status: true, seatsTotal: true, seatsAvailable: true, departureAt: true },
    });
    if (!trip || ((trip.status === 'DRAFT' || trip.status === 'ARCHIVED') && trip.driverId !== viewerId)) throw new NotFoundException();
    return {
      tripId,
      status: trip.status,
      seatsTotal: trip.seatsTotal,
      seatsAvailable: trip.seatsAvailable,
      full: isFull(trip),
      bookable: trip.status === 'SCHEDULED' && trip.seatsAvailable > 0 && trip.departureAt.getTime() > now.getTime(),
      asOf: now.toISOString(),
    };
  }

  /** Archivage automatique : trajets terminés, annulés ou passés depuis plus de N jours, sans réservation active. */
  async autoArchive(now = new Date()): Promise<number> {
    const before = cutoff(now, await this.settings.tripArchiveAfterDays());
    const res = await this.prisma.trip.updateMany({
      where: {
        OR: [
          { status: { in: ['COMPLETED', 'CANCELLED'] }, departureAt: { lt: before } },
          { status: { in: ['SCHEDULED', 'DRAFT'] }, departureAt: { lt: before }, bookings: { none: ACTIVE_BOOKING } },
        ],
      },
      data: { status: 'ARCHIVED', archivedAt: now },
    });
    return res.count;
  }
}
