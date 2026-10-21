import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CancelCause, Prisma, TripStatus } from '@prisma/client';
import { Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { CountriesService } from '../countries/countries.service';
import { vehicleDocumentIssues } from '../drivers/document-requirements';
import { evaluateEligibility, evaluateVehicles, vehicleUsabilityIssue, withVehicles } from '../drivers/eligibility';
import { blurCoord, simplify, toLineStringEwkt } from '../maps/geo';
import { MapsService } from '../maps/maps.service';
import { PrismaService } from '../prisma/prisma.service';
import { refundBookingFunds } from '../payments/settlement-ops';
import { buildQuote } from '../payments/quote';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { TRIP_VEHICLE_SELECT, presentTripVehicle } from '../vehicles/vehicle-presenter';
import { fareCapXof, ROAD_FACTOR, suggestFare, validateFare, validateFareCap } from './fare';
import { resolveBookingMode } from './booking-mode';
import { cleanPreferences } from './trip-preferences';
import { TRIP_CANCELLED_REFUND_REASON } from './trip-cancellation';
import { withDerived } from './trip-rules';
import { CreateTripDto, UpdateTripDto } from './trips.dto';

const MIN_LEAD_MS = 5 * 60_000;
const MAX_LEAD_MS = 90 * 86_400_000;

/**
 * Options d'annulation : avec `search`, une recherche de trajets de remplacement est lancée pour les passagers acceptés.
 * `reason` est le motif du dossier de remplacement ; `cause` est la cause enregistrée sur le trajet et ses réservations
 * (par défaut `DRIVER` : le conducteur annule lui-même).
 */
export interface CancelOptions {
  search?: boolean;
  reason?: 'DRIVER_CANCELLED' | 'DRIVER_UNAVAILABLE' | 'DRIVER_NO_SHOW';
  cause?: CancelCause;
}

/** Bilan d'une annulation de trajet. */
export interface CancelResult {
  cancelled: true;
  /** Réservations annulées (passagers prévenus). */
  notified: number;
  /** Passagers acceptés pour lesquels un remplacement est cherché (remboursés plus tard à défaut). */
  searching: number;
  /** Passagers dont le paiement a été remboursé tout de suite, et le montant (hors remboursements à venir). */
  refundedPassengers: number;
  refundedXof: number;
}

const NOTHING_CANCELLED: CancelResult = { cancelled: true, notified: 0, searching: 0, refundedPassengers: 0, refundedXof: 0 };

export interface TripCoords {
  originLat: number;
  originLng: number;
  destinationLat: number;
  destinationLng: number;
}

/** Bilan de l'annulation des trajets à venir d'un conducteur qui ne peut plus rouler. */
export interface UpcomingCancellation {
  cancelled: number;
  /** Réservations annulées (passagers prévenus). */
  notified: number;
  /** Passagers acceptés pour lesquels une recherche de trajet de remplacement est lancée (remboursés à défaut). */
  searching: number;
  /** Passagers remboursés tout de suite (les remboursements après recherche de remplacement viendront plus tard), et montant. */
  refundedPassengers: number;
  refundedXof: number;
  /** Trajets qui n'ont pas pu être annulés (ils seront repris par le rattrapage quotidien). */
  failed: string[];
}

@Injectable()
export class TripsService {
  private readonly logger = new Logger(TripsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly maps: MapsService,
    private readonly settings: SettingsService,
    private readonly countries: CountriesService,
    @Optional() private readonly storage?: StorageService,
  ) {}

  /** Vérifie qu'un conducteur peut publier : même règle que la validation de son dossier. */
  async assertCanPublish(userId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { userId },
      include: { documents: true, vehicles: { select: { id: true, seats: true, plate: true, active: true } }, user: { select: { countryId: true } } },
    });
    if (!driver) throw new ForbiddenException("Activez d'abord le mode conducteur");
    // Pièces exigées dans le pays du conducteur : les siennes, et celles de chaque véhicule (au moins un véhicule en règle).
    const req = await this.settings.documentRequirements(driver.user.countryId);
    const check = withVehicles(
      evaluateEligibility(
        { verificationStatus: driver.verificationStatus, suspended: driver.suspended, vehicleCount: driver.vehicles.length, documents: driver.documents },
        new Date(),
        req.driver,
      ),
      evaluateVehicles(driver.vehicles, driver.documents, req),
    );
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
  async assertUnderPublicationLimit(userId: string, excludeTripId?: string, countryId?: string) {
    const limit = await this.settings.maxTripsPer24h(countryId);
    const recent = await this.prisma.trip.count({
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

  /** Pièces du véhicule en défaut (liste vide = en règle), d'après la politique du pays. */
  async vehicleDocumentReasons(vehicle: { id: string; plate: string }, countryId?: string): Promise<string[]> {
    const documents = await this.prisma.driverDocument.findMany({ where: { vehicleId: vehicle.id }, select: { type: true, expiresAt: true, status: true, vehicleId: true } });
    return vehicleDocumentIssues(vehicle, documents, await this.settings.documentRequirements(countryId));
  }

  /** Un trajet ne peut être publié qu'avec un véhicule actif (et vérifié si `vehicles.requireVerified` est vrai). */
  async assertVehicleActive(vehicleId: string, countryId?: string) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId }, select: { id: true, plate: true, active: true, verification: true } });
    if (!vehicle) throw new NotFoundException('Véhicule introuvable');
    const issue = vehicleUsabilityIssue(vehicle, await this.settings.vehiclesRequireVerified(countryId));
    if (issue) throw new BadRequestException(issue);
    // Chaque véhicule utilisé doit avoir ses propres pièces en règle (carte grise, assurance…), pas seulement le conducteur.
    const reasons = await this.vehicleDocumentReasons(vehicle, countryId);
    if (reasons.length) throw new ForbiddenException({ message: 'Publication impossible avec ce véhicule', reasons });
  }

  async create(userId: string, dto: CreateTripDto) {
    const draft = dto.draft === true;
    const driver = draft ? await this.assertDriverProfile(userId) : await this.assertCanPublish(userId);
    const vehicle = driver.vehicles.find((v) => v.id === dto.vehicleId);
    if (!vehicle) throw new NotFoundException('Véhicule introuvable');
    if (dto.seats > vehicle.seats) throw new BadRequestException(`Ce véhicule offre ${vehicle.seats} place(s) passager`);

    // Le pays du conducteur donne la devise, le fuseau et les règles ; il doit être ouvert.
    const owner = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { countryId: true } });
    const country = await this.countries.getActive(owner.countryId);
    // Mode de réservation : celui demandé pour ce trajet, sinon la préférence du conducteur (valeur par défaut des nouveaux trajets).
    const prefs = dto.bookingMode ? null : await this.prisma.userPreference.findUnique({ where: { userId }, select: { autoAccept: true } });
    const bookingMode = resolveBookingMode(dto.bookingMode, prefs?.autoAccept);

    // Un brouillon n'est soumis qu'à des validations souples : tout est revérifié à la publication.
    if (!draft) {
      this.assertPublishable(dto.departureAt, dto.flexibleUntil);
      await this.assertUnderPublicationLimit(userId, undefined, country.id);
      await this.assertVehicleActive(dto.vehicleId, country.id);
    }
    // Corridor ouvert (détecté ou demandé) ; obligatoire seulement si le pays l'exige, et jamais pour un brouillon.
    const corridorId = await this.countries.resolveCorridor(country.id, dto.origin, dto.destination, { requestedId: dto.corridorId, draft });

    const route = await this.maps.route(dto.origin, dto.destination);
    const fareSettings = await this.settings.fare(country.id);
    const suggested = suggestFare(route.distanceM, fareSettings);
    const fare = dto.fareXof ?? suggested;
    const fareError = validateFare(fare);
    if (fareError && !draft) throw new BadRequestException(fareError);
    // Un brouillon n'est contrôlé qu'à la publication.
    if (!draft) await this.assertFareWithinCap({ countryId: country.id, corridorId, distanceM: Math.round(route.distanceM), fareXof: fare });

    const id = randomUUID();
    const preferences = cleanPreferences(dto.preferences);
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw(Prisma.sql`
      INSERT INTO "Trip" ("id","driverId","vehicleId","originLabel","destinationLabel","origin","destination","route",
        "departureAt","flexibleUntil","seatsTotal","seatsAvailable","maxDetourMin","suggestedFareXof","fareXof","notes",
        "status","preexistingDeclared","preferences","countryId","corridorId","currencyCode","distanceM","bookingMode","updatedAt")
      VALUES (${id}, ${userId}, ${dto.vehicleId}, ${dto.originLabel}, ${dto.destinationLabel},
        ST_SetSRID(ST_MakePoint(${dto.origin.lng}::float8, ${dto.origin.lat}::float8), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${dto.destination.lng}::float8, ${dto.destination.lat}::float8), 4326)::geography,
        ST_GeogFromText(${toLineStringEwkt(simplify(route.points))}),
        (${dto.departureAt.toISOString()}::timestamptz AT TIME ZONE 'UTC'),
        ${dto.flexibleUntil ? Prisma.sql`(${dto.flexibleUntil.toISOString()}::timestamptz AT TIME ZONE 'UTC')` : Prisma.sql`NULL`},
        ${dto.seats}, ${dto.seats}, ${dto.maxDetourMin ?? 10}, ${suggested}, ${fare}, ${dto.notes ?? null},
        ${draft ? 'DRAFT' : 'SCHEDULED'}::"TripStatus", true,
        ${preferences ? Prisma.sql`${JSON.stringify(preferences)}::jsonb` : Prisma.sql`NULL`},
        ${country.id}, ${corridorId}, ${country.currencyCode}, ${Math.round(route.distanceM)}, ${bookingMode}::"BookingMode", now())`);
      if (dto.waypoints?.length) await this.replaceWaypoints(tx, id, dto.waypoints);
    });

    return this.detail(id, userId);
  }

  /** Distance du trajet (m) : celle figée à la création ; pour un trajet plus ancien, la longueur du tracé, à défaut la ligne directe majorée. */
  async tripDistanceM(tripId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ m: number | null }[]>(Prisma.sql`
      SELECT COALESCE("distanceM", ST_Length(route), ST_Distance(origin, destination) * ${ROAD_FACTOR}) AS m FROM "Trip" WHERE id = ${tripId}`);
    return Number(rows[0]?.m ?? 0);
  }

  /**
   * Plafond de prix (partage de frais) : sans effet tant que `fare.cap` n'est pas activé pour le pays. Un trajet gratuit passe toujours.
   * Le corridor, plus précis, prime sur le plafond au kilomètre.
   */
  async assertFareWithinCap(input: { countryId: string; corridorId: string | null; distanceM: number; fareXof: number | null }) {
    if (!input.fareXof) return;
    const cfg = await this.settings.fareCap(input.countryId);
    if (!cfg.enabled) return;
    const cap = fareCapXof(cfg, await this.countries.corridorFareCap(input.corridorId), input.distanceM);
    const error = validateFareCap(input.fareXof, cap);
    if (error) throw new UnprocessableEntityException({ statusCode: 422, error: 'Unprocessable Entity', message: error, code: 'FARE_ABOVE_CAP', capXof: cap });
  }

  /** À la publication d'un brouillon : le pays doit être ouvert et un corridor ouvert doit convenir (si le pays l'exige). */
  async resolveCorridorForPublication(tripId: string, countryId: string): Promise<string | null> {
    await this.countries.getActive(countryId);
    const c = await this.coords(tripId);
    if (!c) throw new NotFoundException();
    return this.countries.resolveCorridor(countryId, { lat: c.originLat, lng: c.originLng }, { lat: c.destinationLat, lng: c.destinationLng });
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
      { priceXof: trip.fareXof, seats: 1, paymentsEnabled: await this.settings.paymentsEnabled(trip.countryId) },
      await this.settings.commission(trip.countryId),
      await this.settings.cancellationPolicy(trip.countryId),
    );
    const { vehicle, driver, ...rest } = trip;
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
      if (trip.status === 'SCHEDULED' && dto.departureAt.getTime() - Date.now() < MIN_LEAD_MS) throw new BadRequestException('Le départ doit être dans le futur');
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
      if (trip.status !== 'DRAFT') {
        await this.assertFareWithinCap({ countryId: trip.countryId, corridorId: trip.corridorId, distanceM: await this.tripDistanceM(tripId), fareXof: dto.fareXof });
      }
      data.fareXof = dto.fareXof;
    }
    // Le mode se change à tout moment avant le départ : il vaut pour les NOUVELLES demandes, les demandes déjà en attente restent à décider.
    if (dto.bookingMode !== undefined) data.bookingMode = dto.bookingMode;
    if (dto.notes !== undefined) data.notes = dto.notes;
    if (dto.maxDetourMin !== undefined) data.maxDetourMin = dto.maxDetourMin;
    if (dto.preferences !== undefined) data.preferences = (cleanPreferences(dto.preferences) ?? Prisma.DbNull) as Prisma.InputJsonValue;

    await this.prisma.$transaction(async (tx) => {
      await tx.trip.update({ where: { id: tripId }, data });
      if (dto.waypoints !== undefined) await this.replaceWaypoints(tx, tripId, dto.waypoints);
    });
    return this.detail(tripId, userId);
  }

  /**
   * Annule TOUS les trajets à venir (publiés, pas encore partis) d'un conducteur qui n'a plus le droit de publier
   * (suspension, pièce expirée). Pour chaque trajet : passagers prévenus, recherche d'un trajet de remplacement pour les
   * passagers acceptés, remboursement intégral des autres (et des acceptés si rien n'est trouvé), sans pénalité.
   * Un trajet déjà en cours n'est pas touché. Idempotent : seul un trajet encore publié est annulé, on peut donc rejouer.
   * Une erreur sur un trajet n'arrête pas les autres : il est listé dans `failed`.
   */
  async cancelUpcomingForDriver(
    driverId: string,
    reason: NonNullable<CancelOptions['reason']> = 'DRIVER_UNAVAILABLE',
    cause: CancelCause = 'DRIVER_SUSPENDED',
  ): Promise<UpcomingCancellation> {
    const trips = await this.prisma.trip.findMany({ where: { driverId, status: 'SCHEDULED' }, select: { id: true }, orderBy: { departureAt: 'asc' } });
    const out: UpcomingCancellation = { cancelled: 0, notified: 0, searching: 0, refundedPassengers: 0, refundedXof: 0, failed: [] };
    for (const t of trips) {
      try {
        const r = await this.cancel(driverId, t.id, { search: true, reason, cause });
        out.cancelled++;
        out.notified += r.notified;
        out.searching += r.searching;
        out.refundedPassengers += r.refundedPassengers;
        out.refundedXof += r.refundedXof;
      } catch (e) {
        out.failed.push(t.id);
        this.logger.error(`Annulation du trajet ${t.id} (conducteur ${driverId}) : ${(e as Error).message}`);
      }
    }
    return out;
  }

  /**
   * Annule le trajet, libère les réservations et prévient les passagers. La cause (`opts.cause`, `DRIVER` par défaut) est
   * enregistrée sur le trajet (avec la date) et sur chaque réservation annulée, et transmise dans la notification `TRIP_CANCELLED`.
   */
  async cancel(userId: string, tripId: string, opts: CancelOptions = {}): Promise<CancelResult> {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== userId) throw new NotFoundException();
    if (trip.status === 'CANCELLED') return { ...NOTHING_CANCELLED };
    if (trip.status !== 'SCHEDULED') throw new ConflictException("Ce trajet n'est plus annulable");
    const cause: CancelCause = opts.cause ?? 'DRIVER';

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // Garde atomique : un seul appel concurrent peut annuler.
      const done = await tx.trip.updateMany({ where: { id: tripId, status: 'SCHEDULED' }, data: { status: 'CANCELLED', cancelReason: cause, cancelledAt: now } });
      if (done.count !== 1) return { ...NOTHING_CANCELLED };

      const active = await tx.booking.findMany({
        where: { tripId, status: { in: ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'] } },
        select: { id: true, passengerId: true, status: true },
      });
      // Avec recherche de remplacement, les passagers acceptés ne sont pas remboursés tout de suite : leurs fonds restent
      // en séquestre le temps de leur proposer un autre trajet (remboursement intégral automatique à défaut, spécification 10).
      const searching = opts.search ? active.filter((b) => b.status === 'ACCEPTED') : [];
      const searchingIds = new Set(searching.map((b) => b.id));
      let refundedPassengers = 0;
      let refundedXof = 0;
      if (active.length) {
        await tx.booking.updateMany({
          where: { id: { in: active.map((b) => b.id) } },
          data: { status: 'CANCELLED', cancelledBy: 'DRIVER', cancelCause: cause, decidedAt: now },
        });
        await tx.bookingEvent.createMany({
          data: active.map((b) => ({ bookingId: b.id, type: 'TRIP_CANCELLED_BY_DRIVER', actorId: userId })),
        });
        // Annulation par le conducteur : remboursement intégral de chaque paiement en séquestre, sans pénalité.
        for (const b of active) {
          if (searchingIds.has(b.id)) continue;
          const refund = await refundBookingFunds(tx, b.id, TRIP_CANCELLED_REFUND_REASON, { now });
          if (refund && refund.refundXof > 0) {
            refundedPassengers++;
            refundedXof += refund.refundXof;
          }
        }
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
              payload: { tripId, bookingId: b.id, searching: searchingIds.has(b.id), cause },
              dedupeKey: `trip-cancelled:${tripId}:${b.id}`,
            };
            // Une ligne pour l'envoi (push, SMS de secours) et une pour le centre de notifications.
            return [{ ...row, channel: 'PUSH' as const }, { ...row, channel: 'IN_APP' as const, status: 'SENT' as const, dedupeKey: `${row.dedupeKey}:inapp` }];
          }),
          skipDuplicates: true,
        });
      }
      return { cancelled: true as const, notified: active.length, searching: searching.length, refundedPassengers, refundedXof };
    });
  }
}
