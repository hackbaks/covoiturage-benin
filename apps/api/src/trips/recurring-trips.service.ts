import { BadRequestException, Injectable, Logger, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { CountriesService } from '../countries/countries.service';
import { evaluateEligibility } from '../drivers/eligibility';
import { simplify, toLineStringEwkt } from '../maps/geo';
import { MapsService } from '../maps/maps.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { resolveBookingMode } from './booking-mode';
import { ROAD_FACTOR, suggestFare, validateFare } from './fare';
import { occurrencesBetween } from './recurrence';
import { CreateRecurringTripDto } from './trips.dto';
import { TripsService } from './trips.service';

/** Horizon de génération des occurrences concrètes. */
const HORIZON_DAYS = 7;

@Injectable()
export class RecurringTripsService {
  private readonly logger = new Logger(RecurringTripsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly maps: MapsService,
    private readonly settings: SettingsService,
    private readonly trips: TripsService,
    private readonly countries: CountriesService,
  ) {}

  async create(userId: string, dto: CreateRecurringTripDto) {
    const driver = await this.trips.assertCanPublish(userId);
    const vehicle = driver.vehicles.find((v) => v.id === dto.vehicleId);
    if (!vehicle) throw new NotFoundException('Véhicule introuvable');
    if (dto.seats > vehicle.seats) throw new BadRequestException(`Ce véhicule offre ${vehicle.seats} place(s) passager`);

    const owner = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { countryId: true } });
    const country = await this.countries.getActive(owner.countryId);
    const corridorId = await this.countries.resolveCorridor(country.id, dto.origin, dto.destination, { requestedId: dto.corridorId });

    await this.trips.assertVehicleActive(dto.vehicleId, country.id); // véhicule actif et pièces en règle, comme pour un trajet
    const prefs = dto.bookingMode ? null : await this.prisma.userPreference.findUnique({ where: { userId }, select: { autoAccept: true } });
    const bookingMode = resolveBookingMode(dto.bookingMode, prefs?.autoAccept);

    const route = await this.maps.route(dto.origin, dto.destination);
    const fareSettings = await this.settings.fare(country.id);
    const suggested = suggestFare(route.distanceM, fareSettings);
    const fare = dto.fareXof ?? suggested;
    const fareError = validateFare(fare);
    if (fareError) throw new BadRequestException(fareError);
    await this.trips.assertFareWithinCap({ countryId: country.id, corridorId, distanceM: Math.round(route.distanceM), fareXof: fare });

    const id = randomUUID();
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO "RecurringTrip" ("id","driverId","vehicleId","originLabel","destinationLabel","origin","destination","route",
        "weekdays","departureTime","seats","maxDetourMin","active","validFrom","validUntil","suggestedFareXof","fareXof","notes","corridorId","distanceM","bookingMode")
      VALUES (${id}, ${userId}, ${dto.vehicleId}, ${dto.originLabel}, ${dto.destinationLabel},
        ST_SetSRID(ST_MakePoint(${dto.origin.lng}::float8, ${dto.origin.lat}::float8), 4326)::geography,
        ST_SetSRID(ST_MakePoint(${dto.destination.lng}::float8, ${dto.destination.lat}::float8), 4326)::geography,
        ST_GeogFromText(${toLineStringEwkt(simplify(route.points))}),
        ${dto.weekdays}::int[], ${dto.departureTime}, ${dto.seats}, ${dto.maxDetourMin ?? 10}, true,
        (now() AT TIME ZONE 'UTC'),
        ${dto.validUntil ? Prisma.sql`(${dto.validUntil.toISOString()}::timestamptz AT TIME ZONE 'UTC')` : Prisma.sql`NULL`},
        ${suggested}, ${fare}, ${dto.notes ?? null}, ${corridorId}, ${Math.round(route.distanceM)}, ${bookingMode}::"BookingMode")`);

    const generated = await this.generateForRule(id);
    return { id, generated };
  }

  mine(userId: string) {
    return this.prisma.recurringTrip.findMany({ where: { driverId: userId }, orderBy: { validFrom: 'desc' } });
  }

  /**
   * Désactive la règle. Les occurrences futures sans réservation sont annulées ;
   * celles qui ont des passagers restent actives (au conducteur de les annuler explicitement).
   */
  async deactivate(userId: string, ruleId: string) {
    const rule = await this.prisma.recurringTrip.findUnique({ where: { id: ruleId } });
    if (!rule || rule.driverId !== userId) throw new NotFoundException();
    await this.prisma.recurringTrip.update({ where: { id: ruleId }, data: { active: false } });
    const cancelled = await this.prisma.trip.updateMany({
      where: {
        recurringId: ruleId,
        status: 'SCHEDULED',
        departureAt: { gt: new Date() },
        bookings: { none: { status: { in: ['PENDING', 'ACCEPTED'] } } },
      },
      data: { status: 'CANCELLED', cancelReason: 'DRIVER', cancelledAt: new Date() },
    });
    const kept = await this.prisma.trip.count({ where: { recurringId: ruleId, status: 'SCHEDULED', departureAt: { gt: new Date() } } });
    return { deactivated: true, cancelledOccurrences: cancelled.count, keptWithBookings: kept };
  }

  private async ruleDistanceM(ruleId: string): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ m: number | null }[]>(Prisma.sql`
      SELECT COALESCE("distanceM", ST_Length(route), ST_Distance(origin, destination) * ${ROAD_FACTOR}) AS m FROM "RecurringTrip" WHERE id = ${ruleId}`);
    return Number(rows[0]?.m ?? 0);
  }

  /** Crée les occurrences manquantes d'une règle ; idempotent grâce à l'unicité (règle, horaire). */
  async generateForRule(ruleId: string, now = new Date()): Promise<number> {
    const rule = await this.prisma.recurringTrip.findUnique({
      where: { id: ruleId },
      include: { corridor: { include: { originCity: true, destinationCity: true } }, driver: { select: { user: { select: { countryId: true, country: true } } } } },
    });
    if (!rule || !rule.active) return 0;
    // Pays fermé, corridor fermé, ou corridor devenu obligatoire sans que la règle en ait un : plus de nouvelles occurrences.
    const { country } = rule.driver.user;
    if (country.status !== 'ACTIVE') return 0;
    if (rule.corridor && (rule.corridor.status !== 'ACTIVE' || rule.corridor.originCity.status !== 'ACTIVE' || rule.corridor.destinationCity.status !== 'ACTIVE')) return 0;
    if (!rule.corridor && (await this.settings.corridorsRequired(country.id))) return 0;
    // Véhicule désactivé ou dont une pièce exigée manque, est refusée ou a expiré : plus de nouvelles occurrences.
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: rule.vehicleId }, select: { id: true, plate: true, active: true } });
    if (!vehicle?.active || (await this.trips.vehicleDocumentReasons(vehicle, country.id)).length) return 0;
    // Plafond de prix devenu plus strict depuis la création de la règle : plus de nouvelles occurrences au-dessus du plafond.
    try {
      await this.trips.assertFareWithinCap({ countryId: country.id, corridorId: rule.corridorId, distanceM: await this.ruleDistanceM(ruleId), fareXof: rule.fareXof });
    } catch (e) {
      if (e instanceof UnprocessableEntityException) return 0;
      throw e;
    }
    let created = 0;
    for (const at of occurrencesBetween(rule, now, HORIZON_DAYS, country.timezone)) {
      created += await this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO "Trip" ("id","driverId","vehicleId","recurringId","originLabel","destinationLabel","origin","destination","route",
          "departureAt","seatsTotal","seatsAvailable","maxDetourMin","suggestedFareXof","fareXof","notes","status","preexistingDeclared",
          "countryId","corridorId","currencyCode","distanceM","bookingMode","updatedAt")
        SELECT ${randomUUID()}, r."driverId", r."vehicleId", r.id, r."originLabel", r."destinationLabel", r.origin, r.destination, r.route,
          (${at.toISOString()}::timestamptz AT TIME ZONE 'UTC'), r.seats, r.seats, r."maxDetourMin", r."suggestedFareXof", r."fareXof", r.notes,
          'SCHEDULED', true, ${country.id}, r."corridorId", ${country.currencyCode}, r."distanceM", r."bookingMode", now()
        FROM "RecurringTrip" r WHERE r.id = ${ruleId}
        ON CONFLICT ("recurringId","departureAt") DO NOTHING`);
    }
    return created;
  }

  /** Tâche quotidienne : génère la semaine à venir pour les conducteurs encore éligibles. */
  @Cron('0 2 * * *', { timeZone: 'Africa/Porto-Novo' })
  async generateAll(now = new Date()): Promise<number> {
    const rules = await this.prisma.recurringTrip.findMany({
      where: { active: true, OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
      include: {
        driver: { include: { documents: true, vehicles: { select: { id: true } } } },
      },
    });
    let total = 0;
    for (const rule of rules) {
      const { driver } = rule;
      const eligible = evaluateEligibility(
        {
          verificationStatus: driver.verificationStatus,
          suspended: driver.suspended,
          vehicleCount: driver.vehicles.length,
          documents: driver.documents,
        },
        now,
      ).eligible;
      if (!eligible) continue; // conducteur suspendu ou pièce expirée : plus de nouvelles occurrences
      total += await this.generateForRule(rule.id, now);
    }
    this.logger.log(`Trajets récurrents : ${total} occurrence(s) créée(s)`);
    return total;
  }
}
