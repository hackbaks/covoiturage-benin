import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { evaluateEligibility } from '../drivers/eligibility';
import { blurCoord, simplify, toLineStringEwkt } from '../maps/geo';
import { MapsService } from '../maps/maps.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { suggestFare, validateFare } from './fare';
import { CreateTripDto, UpdateTripDto } from './trips.dto';

const MIN_LEAD_MS = 5 * 60_000;
const MAX_LEAD_MS = 90 * 86_400_000;

export interface TripCoords {
  originLat: number;
  originLng: number;
  destinationLat: number;
  destinationLng: number;
}

@Injectable()
export class TripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly maps: MapsService,
    private readonly settings: SettingsService,
  ) {}

  /** Vérifie qu'un conducteur peut publier : même règle que la validation de son dossier. */
  async assertCanPublish(userId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { userId },
      include: { documents: true, vehicles: { select: { id: true, seats: true } } },
    });
    if (!driver) throw new ForbiddenException("Activez d'abord le mode conducteur");
    const check = evaluateEligibility({
      verificationStatus: driver.verificationStatus,
      suspended: driver.suspended,
      vehicleCount: driver.vehicles.length,
      documents: driver.documents,
    });
    if (!check.eligible) throw new ForbiddenException({ message: 'Publication impossible', reasons: check.reasons });
    return driver;
  }

  async create(userId: string, dto: CreateTripDto) {
    const driver = await this.assertCanPublish(userId);
    const vehicle = driver.vehicles.find((v) => v.id === dto.vehicleId);
    if (!vehicle) throw new NotFoundException('Véhicule introuvable');
    if (dto.seats > vehicle.seats) throw new BadRequestException(`Ce véhicule offre ${vehicle.seats} place(s) passager`);

    const lead = dto.departureAt.getTime() - Date.now();
    if (lead < MIN_LEAD_MS) throw new BadRequestException('Le départ doit être dans le futur (5 minutes minimum)');
    if (lead > MAX_LEAD_MS) throw new BadRequestException('Le départ ne peut pas dépasser 90 jours');
    if (dto.flexibleUntil && dto.flexibleUntil <= dto.departureAt) {
      throw new BadRequestException("La fin de plage horaire doit suivre l'heure de départ");
    }

    // Anti-détournement : plafond de publications sur 24 h.
    const limit = await this.settings.maxTripsPer24h();
    const recent = await this.prisma.trip.count({
      where: { driverId: userId, recurringId: null, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    });
    if (recent >= limit) {
      throw new UnprocessableEntityException(`Limite de ${limit} trajets publiés par 24 h atteinte`);
    }

    const route = await this.maps.route(dto.origin, dto.destination);
    const fareSettings = await this.settings.fare();
    const suggested = suggestFare(route.distanceM, fareSettings);
    const fare = dto.fareXof ?? suggested;
    const fareError = validateFare(fare, suggested, fareSettings);
    if (fareError) throw new BadRequestException(fareError);

    const id = randomUUID();
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO "Trip" ("id","driverId","vehicleId","originLabel","destinationLabel","origin","destination","route",
        "departureAt","flexibleUntil","seatsTotal","seatsAvailable","maxDetourMin","suggestedFareXof","fareXof","notes",
        "status","preexistingDeclared","updatedAt")
      VALUES (${id}, ${userId}, ${dto.vehicleId}, ${dto.originLabel}, ${dto.destinationLabel},
        ST_SetSRID(ST_MakePoint(${dto.origin.lng}::float8, ${dto.origin.lat}::float8), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${dto.destination.lng}::float8, ${dto.destination.lat}::float8), 4326)::geography,
        ST_GeogFromText(${toLineStringEwkt(simplify(route.points))}),
        (${dto.departureAt.toISOString()}::timestamptz AT TIME ZONE 'UTC'),
        ${dto.flexibleUntil ? Prisma.sql`(${dto.flexibleUntil.toISOString()}::timestamptz AT TIME ZONE 'UTC')` : Prisma.sql`NULL`},
        ${dto.seats}, ${dto.seats}, ${dto.maxDetourMin ?? 10}, ${suggested}, ${fare}, ${dto.notes ?? null},
        'SCHEDULED', true, now())`);

    return this.detail(id, userId);
  }

  /** Coordonnées lisibles d'un trajet (les colonnes géographiques ne passent pas par le client typé). */
  async coords(tripId: string): Promise<TripCoords | null> {
    const rows = await this.prisma.$queryRaw<TripCoords[]>(Prisma.sql`
      SELECT ST_Y(origin::geometry) AS "originLat", ST_X(origin::geometry) AS "originLng",
             ST_Y(destination::geometry) AS "destinationLat", ST_X(destination::geometry) AS "destinationLng"
      FROM "Trip" WHERE id = ${tripId}`);
    return rows[0] ?? null;
  }

  async detail(tripId: string, viewerId: string) {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      include: {
        vehicle: { select: { brand: true, model: true, color: true, plate: true, seats: true } },
        driver: {
          select: {
            verificationStatus: true,
            user: { select: { firstName: true, photoKey: true } },
          },
        },
      },
    });
    if (!trip) throw new NotFoundException();

    const isOwner = trip.driverId === viewerId;
    const accepted = isOwner || (await this.isAcceptedPassenger(tripId, viewerId));
    const [rawCoords, rating] = await Promise.all([
      this.coords(tripId),
      this.prisma.review.aggregate({ where: { targetId: trip.driverId }, _avg: { rating: true }, _count: true }),
    ]);

    // Un trajet annulé ou complet reste lisible par son conducteur et ses passagers uniquement.
    // Coordonnées exactes réservées au conducteur et aux passagers acceptés.
    const coords = rawCoords && (accepted ? rawCoords : {
      originLat: blurCoord(rawCoords.originLat),
      originLng: blurCoord(rawCoords.originLng),
      destinationLat: blurCoord(rawCoords.destinationLat),
      destinationLng: blurCoord(rawCoords.destinationLng),
    });

    if (!isOwner && trip.status === 'CANCELLED') {
      const hasBooking = await this.prisma.booking.count({ where: { tripId, passengerId: viewerId } });
      if (!hasBooking) throw new NotFoundException();
    }

    const { vehicle, driver, ...rest } = trip;
    return {
      ...rest,
      ...coords,
      // La plaque n'est montrée qu'au conducteur et aux passagers acceptés (affichée avant embarquement).
      vehicle: accepted ? vehicle : { ...vehicle, plate: undefined },
      driver: {
        id: trip.driverId,
        firstName: driver.user.firstName,
        verified: driver.verificationStatus === 'VERIFIED',
        rating: rating._avg.rating,
        ratingCount: rating._count,
      },
    };
  }

  private async isAcceptedPassenger(tripId: string, userId: string) {
    return (await this.prisma.booking.count({ where: { tripId, passengerId: userId, status: 'ACCEPTED' } })) > 0;
  }

  mine(userId: string, status?: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED') {
    return this.prisma.trip.findMany({
      where: { driverId: userId, ...(status ? { status } : {}) },
      orderBy: { departureAt: 'desc' },
      take: 100,
    });
  }

  async update(userId: string, tripId: string, dto: UpdateTripDto) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== userId) throw new NotFoundException();
    if (trip.status !== 'SCHEDULED') throw new ConflictException('Ce trajet ne peut plus être modifié');

    const data: Prisma.TripUpdateInput = {};

    if (dto.departureAt) {
      if (dto.departureAt.getTime() - Date.now() < MIN_LEAD_MS) throw new BadRequestException('Le départ doit être dans le futur');
      // Changer l'horaire d'un trajet déjà réservé fausserait l'engagement pris avec les passagers.
      // Condition évaluée dans la requête elle-même : une réservation simultanée ne peut pas passer entre-deux.
      const changed = await this.prisma.$executeRaw(Prisma.sql`
        UPDATE "Trip" SET "departureAt" = (${dto.departureAt.toISOString()}::timestamptz AT TIME ZONE 'UTC'), "updatedAt" = now()
        WHERE id = ${tripId} AND status = 'SCHEDULED' AND "seatsAvailable" = "seatsTotal"`);
      if (changed !== 1) throw new ConflictException("L'horaire ne peut plus changer : des places sont réservées");
    }
    if (dto.seats !== undefined) {
      const vehicle = await this.prisma.vehicle.findUnique({ where: { id: trip.vehicleId } });
      if (vehicle && dto.seats > vehicle.seats) throw new BadRequestException(`Ce véhicule offre ${vehicle.seats} place(s)`);
      // Nouveau total moins les places déjà réservées, calculé côté base au moment de l'écriture.
      const changed = await this.prisma.$executeRaw(Prisma.sql`
        UPDATE "Trip" SET "seatsAvailable" = ${dto.seats} - ("seatsTotal" - "seatsAvailable"), "seatsTotal" = ${dto.seats}, "updatedAt" = now()
        WHERE id = ${tripId} AND status = 'SCHEDULED' AND ${dto.seats} >= ("seatsTotal" - "seatsAvailable")`);
      if (changed !== 1) throw new ConflictException('Des places sont déjà réservées au-delà de ce nombre');
    }
    if (dto.fareXof !== undefined) {
      const fareSettings = await this.settings.fare();
      const error = validateFare(dto.fareXof, trip.suggestedFareXof ?? dto.fareXof, fareSettings);
      if (error) throw new BadRequestException(error);
      data.fareXof = dto.fareXof;
    }
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.maxDetourMin !== undefined) data.maxDetourMin = dto.maxDetourMin;

    await this.prisma.trip.update({ where: { id: tripId }, data });
    return this.detail(tripId, userId);
  }

  /** Annule le trajet, libère les réservations et prévient les passagers. */
  async cancel(userId: string, tripId: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== userId) throw new NotFoundException();
    if (trip.status === 'CANCELLED') return { cancelled: true, notified: 0 };
    if (trip.status !== 'SCHEDULED') throw new ConflictException("Ce trajet n'est plus annulable");

    return this.prisma.$transaction(async (tx) => {
      // Garde atomique : un seul appel concurrent peut annuler.
      const done = await tx.trip.updateMany({ where: { id: tripId, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
      if (done.count !== 1) return { cancelled: true, notified: 0 };

      const active = await tx.booking.findMany({
        where: { tripId, status: { in: ['PENDING', 'ACCEPTED'] } },
        select: { id: true, passengerId: true },
      });
      if (active.length) {
        await tx.booking.updateMany({
          where: { id: { in: active.map((b) => b.id) } },
          data: { status: 'CANCELLED', cancelledBy: 'DRIVER', decidedAt: new Date() },
        });
        await tx.bookingEvent.createMany({
          data: active.map((b) => ({ bookingId: b.id, type: 'TRIP_CANCELLED_BY_DRIVER', actorId: userId })),
        });
        await tx.notification.createMany({
          data: active.map((b) => ({
            userId: b.passengerId,
            channel: 'PUSH' as const,
            type: 'TRIP_CANCELLED',
            payload: { tripId, bookingId: b.id },
            dedupeKey: `trip-cancelled:${tripId}:${b.id}`,
          })),
          skipDuplicates: true,
        });
      }
      return { cancelled: true, notified: active.length };
    });
  }
}
