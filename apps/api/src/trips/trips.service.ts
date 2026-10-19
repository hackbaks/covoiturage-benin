import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Prisma, TripStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { evaluateEligibility, vehicleUsabilityIssue } from '../drivers/eligibility';
import { blurCoord, simplify, toLineStringEwkt } from '../maps/geo';
import { MapsService } from '../maps/maps.service';
import { PrismaService } from '../prisma/prisma.service';
import { refundBookingFunds } from '../payments/settlement-ops';
import { buildQuote } from '../payments/quote';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { TRIP_VEHICLE_SELECT, presentTripVehicle } from '../vehicles/vehicle-presenter';
import { suggestFare, validateFare } from './fare';
import { cleanPreferences } from './trip-preferences';
import { withDerived } from './trip-rules';
import { CreateTripDto, UpdateTripDto } from './trips.dto';

const MIN_LEAD_MS = 5 * 60_000;
const MAX_LEAD_MS = 90 * 86_400_000;

/** Options d'annulation : avec `search`, une recherche de trajets de remplacement est lancée pour les passagers acceptés. */
export interface CancelOptions {
  search?: boolean;
  reason?: 'DRIVER_CANCELLED' | 'DRIVER_UNAVAILABLE' | 'DRIVER_NO_SHOW';
}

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
    @Optional() private readonly storage?: StorageService,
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

  /** Brouillon : seul le profil conducteur est exigé (le dossier complet est vérifié à la publication). */
  async assertDriverProfile(userId: string) {
    const driver = await this.prisma.driver.findUnique({ where: { userId }, include: { vehicles: { select: { id: true, seats: true } } } });
    if (!driver) throw new ForbiddenException("Activez d'abord le mode conducteur");
    return driver;
  }

  /** Remplace les étapes intermédiaires (arrêts libres) d'un trajet. */
  async replaceWaypoints(tx: Prisma.TransactionClient, tripId: string, waypoints: { label: string; lat: number; lng: number }[]) {
    await tx.tripWaypoint.deleteMany({ where: { tripId } });
    let seq = 0;
    for (const w of waypoints) {
      await tx.$executeRaw(Prisma.sql`
        INSERT INTO "TripWaypoint" ("id","tripId","seq","label","point","isMeetingPoint")
        VALUES (${randomUUID()}, ${tripId}, ${seq++}, ${w.label},
          ST_SetSRID(ST_MakePoint(${w.lng}::float8, ${w.lat}::float8), 4326)::geography, false)`);
    }
  }

  /** Date de départ valide pour un trajet publié (dans le futur, à 90 jours au plus). */
  assertPublishable(departureAt: Date, flexibleUntil?: Date | null) {
    const lead = departureAt.getTime() - Date.now();
    if (lead < MIN_LEAD_MS) throw new BadRequestException('Le départ doit être dans le futur (5 minutes minimum)');
    if (lead > MAX_LEAD_MS) throw new BadRequestException('Le départ ne peut pas dépasser 90 jours');
    if (flexibleUntil && flexibleUntil <= departureAt) {
      throw new BadRequestException("La fin de plage horaire doit suivre l'heure de départ");
    }
  }

  /** Anti-détournement : plafond de publications sur 24 h (les brouillons ne comptent pas). */
  async assertUnderPublicationLimit(userId: string, excludeTripId?: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const limit = await this.settings.maxTripsPer24h();
    const recent = await db.trip.count({
      where: {
        driverId: userId,
        recurringId: null,
        status: { not: 'DRAFT' },
        ...(excludeTripId ? { id: { not: excludeTripId } } : {}),
        createdAt: { gte: new Date(Date.now() - 86_400_000) },
      },
    });
    if (recent >= limit) throw new UnprocessableEntityException(`Limite de ${limit} trajets publiés par 24 h atteinte`);
  }

  /** Plafond de brouillons par conducteur : un brouillon déclenche un calcul d'itinéraire facturé. */
  async assertUnderDraftLimit(userId: string) {
    const limit = await this.settings.maxTripDrafts();
    const drafts = await this.prisma.trip.count({ where: { driverId: userId, status: 'DRAFT' } });
    if (drafts >= limit) throw new UnprocessableEntityException(`Limite de ${limit} brouillons atteinte : publiez ou supprimez-en`);
  }

  /** Verrou consultatif par conducteur, relâché à la fin de la transaction : sérialise les contrôles de plafond. */
  async lockDriver(tx: Prisma.TransactionClient, userId: string) {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`trips-publish:${userId}`}))`);
  }

  /** Un trajet ne peut être publié qu'avec un véhicule actif (et vérifié si `vehicles.requireVerified` est vrai). */
  async assertVehicleActive(vehicleId: string) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { active: true, verification: true } });
    if (!vehicle) throw new NotFoundException('Véhicule introuvable');
    const issue = vehicleUsabilityIssue(vehicle, await this.settings.vehiclesRequireVerified());
    if (issue) throw new BadRequestException(issue);
  }

  async create(userId: string, dto: CreateTripDto) {
    const draft = dto.draft === true;
    const driver = draft ? await this.assertDriverProfile(userId) : await this.assertCanPublish(userId);
    const vehicle = driver.vehicles.find((v) => v.id === dto.vehicleId);
    if (!vehicle) throw new NotFoundException('Véhicule introuvable');
    if (dto.seats > vehicle.seats) throw new BadRequestException(`Ce véhicule offre ${vehicle.seats} place(s) passager`);

    // Un brouillon n'est soumis qu'à des validations souples : tout est revérifié à la publication.
    if (!draft) {
      this.assertPublishable(dto.departureAt, dto.flexibleUntil);
      await this.assertUnderPublicationLimit(userId);
      await this.assertVehicleActive(dto.vehicleId);
    } else {
      await this.assertUnderDraftLimit(userId);
    }

    const route = await this.maps.route(dto.origin, dto.destination, { userId });
    // Le prix est celui du conducteur, jamais calculé à sa place (spécification 1.1). Seul un brouillon peut l'omettre.
    if (dto.fareXof === undefined && !draft) throw new BadRequestException('Indiquez le prix par passager (0 pour un trajet gratuit)');
    const fare = dto.fareXof ?? null;
    const fareError = fare === null ? null : validateFare(fare);
    if (fareError && !draft) throw new BadRequestException(fareError);

    const id = randomUUID();
    const preferences = cleanPreferences(dto.preferences);
    await this.prisma.$transaction(async (tx) => {
      // Le contrôle fait plus haut est un filtre rapide ; celui-ci, sous verrou, est le seul fiable face à des créations simultanées.
      if (!draft) {
        await this.lockDriver(tx, userId);
        await this.assertUnderPublicationLimit(userId, undefined, tx);
      }
      await tx.$executeRaw(Prisma.sql`
      INSERT INTO "Trip" ("id","driverId","vehicleId","originLabel","destinationLabel","origin","destination","route",
        "departureAt","flexibleUntil","seatsTotal","seatsAvailable","maxDetourMin","suggestedFareXof","fareXof","notes",
        "status","preexistingDeclared","preferences","updatedAt")
      VALUES (${id}, ${userId}, ${dto.vehicleId}, ${dto.originLabel}, ${dto.destinationLabel},
        ST_SetSRID(ST_MakePoint(${dto.origin.lng}::float8, ${dto.origin.lat}::float8), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${dto.destination.lng}::float8, ${dto.destination.lat}::float8), 4326)::geography,
        ST_GeogFromText(${toLineStringEwkt(simplify(route.points))}),
        (${dto.departureAt.toISOString()}::timestamptz AT TIME ZONE 'UTC'),
        ${dto.flexibleUntil ? Prisma.sql`(${dto.flexibleUntil.toISOString()}::timestamptz AT TIME ZONE 'UTC')` : Prisma.sql`NULL`},
        ${dto.seats}, ${dto.seats}, ${dto.maxDetourMin ?? 10}, NULL, ${fare}, ${dto.notes ?? null},
        ${draft ? 'DRAFT' : 'SCHEDULED'}::"TripStatus", true,
        ${preferences ? Prisma.sql`${JSON.stringify(preferences)}::jsonb` : Prisma.sql`NULL`}, now())`);
      if (dto.waypoints?.length) await this.replaceWaypoints(tx, id, dto.waypoints);
    });

    return this.detail(id, userId);
  }

  /** Aide facultative à la saisie : montant indicatif d'après la distance, jamais appliqué automatiquement. */
  async fareSuggestion(origin: { lat: number; lng: number }, destination: { lat: number; lng: number }) {
    const route = await this.maps.route(origin, destination);
    return { suggestedFareXof: suggestFare(route.distanceM, await this.settings.fare()), distanceM: route.distanceM };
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
        vehicle: { select: TRIP_VEHICLE_SELECT },
        waypoints: { select: { seq: true, label: true, isMeetingPoint: true }, orderBy: { seq: 'asc' } },
        driver: {
          select: {
            verificationStatus: true,
            user: { select: { firstName: true, photoKey: true, identityStatus: true } },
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

    // Brouillons et trajets archivés ne sont visibles que de leur conducteur.
    if (!isOwner && (trip.status === 'DRAFT' || trip.status === 'ARCHIVED')) throw new NotFoundException();
    if (!isOwner && trip.status === 'CANCELLED') {
      const hasBooking = await this.prisma.booking.count({ where: { tripId, passengerId: viewerId } });
      if (!hasBooking) throw new NotFoundException();
    }

    // Prix, commission et total à payer pour une place : le passager voit tout avant de réserver (spécification 1.3).
    const pricing = buildQuote(
      { priceXof: trip.fareXof, seats: 1, paymentsEnabled: await this.settings.paymentsEnabled() },
      await this.settings.commission(),
      await this.settings.cancellationPolicy(),
    );
    // Le montant recommandé n'est jamais exposé : seul le prix fixé par le conducteur est visible.
    const { vehicle, driver, suggestedFareXof: _suggested, ...rest } = trip;
    return {
      ...withDerived(rest),
      ...coords,
      pricing,
      // La plaque n'est montrée qu'au conducteur et aux passagers acceptés (affichée avant embarquement).
      vehicle: await presentTripVehicle(this.storage, vehicle, accepted),
      driver: {
        id: trip.driverId,
        firstName: driver.user.firstName,
        verified: driver.verificationStatus === 'VERIFIED',
        identityVerified: driver.user.identityStatus === 'VERIFIED',
        rating: rating._avg.rating,
        ratingCount: rating._count,
      },
    };
  }

  private async isAcceptedPassenger(tripId: string, userId: string) {
    return (await this.prisma.booking.count({ where: { tripId, passengerId: userId, status: 'ACCEPTED' } })) > 0;
  }

  async mine(userId: string, status?: TripStatus) {
    const trips = await this.prisma.trip.findMany({
      where: { driverId: userId, ...(status ? { status } : {}) },
      orderBy: { departureAt: 'desc' },
      take: 100,
    });
    return trips.map((t) => withDerived(t));
  }

  async update(userId: string, tripId: string, dto: UpdateTripDto) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== userId) throw new NotFoundException();
    if (trip.status !== 'SCHEDULED' && trip.status !== 'DRAFT') throw new ConflictException('Ce trajet ne peut plus être modifié');

    // Dès qu'une réservation est acceptée, le prix, l'itinéraire et le détour sont figés (engagement envers le passager).
    if ((dto.fareXof !== undefined || dto.waypoints !== undefined || dto.maxDetourMin !== undefined) &&
        (await this.prisma.booking.count({ where: { tripId, status: 'ACCEPTED' } })) > 0) {
      throw new ConflictException('Des réservations sont acceptées : prix, étapes et détour ne peuvent plus changer');
    }

    const data: Prisma.TripUpdateInput = {};

    if (dto.departureAt) {
      if (trip.status === 'SCHEDULED') this.assertPublishable(dto.departureAt, trip.flexibleUntil);
      // Changer l'horaire d'un trajet déjà réservé fausserait l'engagement pris avec les passagers.
      // Condition évaluée dans la requête elle-même : une réservation simultanée ne peut pas passer entre-deux.
      const changed = await this.prisma.$executeRaw(Prisma.sql`
        UPDATE "Trip" SET "departureAt" = (${dto.departureAt.toISOString()}::timestamptz AT TIME ZONE 'UTC'), "updatedAt" = now()
        WHERE id = ${tripId} AND status IN ('SCHEDULED','DRAFT') AND "seatsAvailable" = "seatsTotal"`);
      if (changed !== 1) throw new ConflictException("L'horaire ne peut plus changer : des places sont réservées");
    }
    if (dto.seats !== undefined) {
      const vehicle = await this.prisma.vehicle.findUnique({ where: { id: trip.vehicleId } });
      if (vehicle && dto.seats > vehicle.seats) throw new BadRequestException(`Ce véhicule offre ${vehicle.seats} place(s)`);
      // Nouveau total moins les places déjà réservées, calculé côté base au moment de l'écriture.
      const changed = await this.prisma.$executeRaw(Prisma.sql`
        UPDATE "Trip" SET "seatsAvailable" = ${dto.seats} - ("seatsTotal" - "seatsAvailable"), "seatsTotal" = ${dto.seats}, "updatedAt" = now()
        WHERE id = ${tripId} AND status IN ('SCHEDULED','DRAFT') AND ${dto.seats} >= ("seatsTotal" - "seatsAvailable")`);
      if (changed !== 1) throw new ConflictException('Des places sont déjà réservées au-delà de ce nombre');
    }
    if (dto.fareXof !== undefined) {
      const error = validateFare(dto.fareXof);
      if (error) throw new BadRequestException(error);
      data.fareXof = dto.fareXof;
    }
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.maxDetourMin !== undefined) data.maxDetourMin = dto.maxDetourMin;
    if (dto.preferences !== undefined) data.preferences = (cleanPreferences(dto.preferences) ?? Prisma.DbNull) as Prisma.InputJsonValue;

    await this.prisma.$transaction(async (tx) => {
      await tx.trip.update({ where: { id: tripId }, data });
      if (dto.waypoints !== undefined) await this.replaceWaypoints(tx, tripId, dto.waypoints);
    });
    return this.detail(tripId, userId);
  }

  /** Annule le trajet, libère les réservations et prévient les passagers. */
  async cancel(userId: string, tripId: string, opts: CancelOptions = {}) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== userId) throw new NotFoundException();
    if (trip.status === 'CANCELLED') return { cancelled: true, notified: 0, searching: 0 };
    if (trip.status !== 'SCHEDULED') throw new ConflictException("Ce trajet n'est plus annulable");

    return this.prisma.$transaction(async (tx) => {
      // Garde atomique : un seul appel concurrent peut annuler.
      const done = await tx.trip.updateMany({ where: { id: tripId, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } });
      if (done.count !== 1) return { cancelled: true, notified: 0, searching: 0 };

      const active = await tx.booking.findMany({
        where: { tripId, status: { in: ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'] } },
        select: { id: true, passengerId: true, status: true },
      });
      // Avec recherche de remplacement, les passagers acceptés ne sont pas remboursés tout de suite : leurs fonds restent
      // en séquestre le temps de leur proposer un autre trajet (remboursement intégral automatique à défaut, spécification 10).
      const searching = opts.search ? active.filter((b) => b.status === 'ACCEPTED') : [];
      const searchingIds = new Set(searching.map((b) => b.id));
      if (active.length) {
        await tx.booking.updateMany({
          where: { id: { in: active.map((b) => b.id) } },
          data: { status: 'CANCELLED', cancelledBy: 'DRIVER', decidedAt: new Date() },
        });
        await tx.bookingEvent.createMany({
          data: active.map((b) => ({ bookingId: b.id, type: 'TRIP_CANCELLED_BY_DRIVER', actorId: userId })),
        });
        // Annulation par le conducteur : remboursement intégral de chaque paiement en séquestre, sans pénalité.
        for (const b of active) if (!searchingIds.has(b.id)) await refundBookingFunds(tx, b.id, 'TRIP_CANCELLED_BY_DRIVER', { now: new Date() });
        if (searching.length) {
          await tx.replacementCase.createMany({
            data: searching.map((b) => ({ bookingId: b.id, tripId, reason: opts.reason ?? 'DRIVER_CANCELLED' })),
            skipDuplicates: true,
          });
        }
        await tx.notification.createMany({
          data: active.flatMap((b) => {
            const row = {
              userId: b.passengerId,
              type: 'TRIP_CANCELLED',
              payload: { tripId, bookingId: b.id, searching: searchingIds.has(b.id) },
              dedupeKey: `trip-cancelled:${tripId}:${b.id}`,
            };
            // Une ligne pour l'envoi (push, SMS de secours) et une pour le centre de notifications.
            return [{ ...row, channel: 'PUSH' as const }, { ...row, channel: 'IN_APP' as const, status: 'SENT' as const, dedupeKey: `${row.dedupeKey}:inapp` }];
          }),
          skipDuplicates: true,
        });
      }
      return { cancelled: true, notified: active.length, searching: searching.length };
    });
  }
}
