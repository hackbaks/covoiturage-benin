/**
 * Tests d'intégration sur une vraie base PostgreSQL + PostGIS.
 * Activés avec RUN_DB_TESTS=1 (la base doit être migrée : `prisma migrate deploy`).
 */
import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { MapsService } from '../src/maps/maps.service';
import { StubMapsProvider } from '../src/maps/stub.provider';
import { MatchingService } from '../src/matching/matching.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { SettingsService } from '../src/settings/settings.service';
import { RecurringTripsService } from '../src/trips/recurring-trips.service';
import { TripsService } from '../src/trips/trips.service';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const tag = Date.now().toString().slice(-7);

const COTONOU = { lat: 6.3703, lng: 2.3912 };
const PORTO_NOVO = { lat: 6.4969, lng: 2.6289 };
// Point d'embarquement ≈ 500 m de Cotonou, sur l'axe vers Porto-Novo
const NEAR_COTONOU = { lat: 6.3735, lng: 2.3955 };

run('Base de données (PostGIS)', () => {
  const prisma = new PrismaService();
  const settings = new SettingsService(prisma);
  const maps = new MapsService(new StubMapsProvider());
  const trips = new TripsService(prisma, maps, settings);
  const recurring = new RecurringTripsService(prisma, maps, settings, trips);
  const matching = new MatchingService(prisma);

  let driverId: string;
  let otherDriverId: string;
  let passengerId: string;
  let vehicleId: string;
  const userIds: string[] = [];
  const departAt = new Date(Date.now() + 3 * 3_600_000);

  async function makeUser(suffix: string, verified: boolean) {
    const user = await prisma.user.create({ data: { phone: `+22999${tag}${suffix}`, firstName: `Test${suffix}` } });
    userIds.push(user.id);
    if (verified) {
      await prisma.driver.create({ data: { userId: user.id, verificationStatus: 'VERIFIED' } });
      const future = new Date(Date.now() + 365 * 86_400_000);
      await prisma.driverDocument.createMany({
        data: [
          { driverId: user.id, type: 'ID_CARD', storageKey: `t/${user.id}/1`, expiresAt: future, status: 'VERIFIED' },
          { driverId: user.id, type: 'DRIVING_LICENSE', storageKey: `t/${user.id}/2`, expiresAt: future, status: 'VERIFIED' },
        ],
      });
      await prisma.vehicle.create({
        data: { driverId: user.id, plate: `T${tag}${suffix}`, brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3 },
      });
    }
    return user.id;
  }

  const tripInput = (over: Record<string, unknown> = {}) => ({
    originLabel: 'Cotonou',
    destinationLabel: 'Porto-Novo',
    origin: COTONOU,
    destination: PORTO_NOVO,
    departureAt: departAt,
    seats: 3,
    vehicleId,
    preexistingDeclared: true,
    ...over,
  });

  const searchParams = (over: Record<string, unknown> = {}) => ({
    originLat: NEAR_COTONOU.lat,
    originLng: NEAR_COTONOU.lng,
    destLat: PORTO_NOVO.lat,
    destLng: PORTO_NOVO.lng,
    departAt,
    windowMin: 60,
    seats: 1,
    maxWalkM: 1500,
    ...over,
  });

  beforeAll(async () => {
    await prisma.$connect();
    driverId = await makeUser('1', true);
    otherDriverId = await makeUser('2', true);
    passengerId = await makeUser('3', false);
    vehicleId = (await prisma.vehicle.findFirstOrThrow({ where: { driverId } })).id;
  });

  afterAll(async () => {
    const trips = await prisma.trip.findMany({ where: { driverId: { in: userIds } }, select: { id: true } });
    const tripIds = trips.map((t) => t.id);
    await prisma.bookingEvent.deleteMany({ where: { booking: { tripId: { in: tripIds } } } });
    await prisma.booking.deleteMany({ where: { tripId: { in: tripIds } } });
    await prisma.trip.deleteMany({ where: { id: { in: tripIds } } });
    await prisma.recurringTrip.deleteMany({ where: { driverId: { in: userIds } } });
    await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.searchEvent.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.block.deleteMany({ where: { OR: [{ blockerId: { in: userIds } }, { blockedId: { in: userIds } }] } });
    await prisma.vehicle.deleteMany({ where: { driverId: { in: userIds } } });
    await prisma.driverDocument.deleteMany({ where: { driverId: { in: userIds } } });
    await prisma.driver.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  it('les index GIST et les contraintes CHECK existent', async () => {
    const idx = await prisma.$queryRaw<{ indexname: string }[]>`SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE '%_gist'`;
    expect(idx.map((i) => i.indexname).sort()).toEqual(
      ['MeetingPoint_point_gist', 'TripWaypoint_point_gist', 'Trip_destination_gist', 'Trip_origin_gist', 'Trip_route_gist'].sort(),
    );
    const t = await trips.create(driverId, tripInput({ departureAt: new Date(Date.now() + 40 * 3_600_000) }));
    await expect(
      prisma.$executeRaw`UPDATE "Trip" SET "seatsAvailable" = 99 WHERE id = ${t.id}`,
    ).rejects.toThrow();
    await trips.cancel(driverId, t.id);
  });

  it('publie un trajet avec coordonnées, itinéraire et tarif recommandé', async () => {
    const t = await trips.create(driverId, tripInput());
    expect(t.originLat).toBeCloseTo(COTONOU.lat, 3);
    expect(t.destinationLng).toBeCloseTo(PORTO_NOVO.lng, 3);
    expect(t.seatsAvailable).toBe(3);
    expect(t.fareXof).toBe(t.suggestedFareXof);
    expect(t.vehicle.plate).toBe(`T${tag}1`); // visible pour le conducteur
    const route = await prisma.$queryRaw<{ n: number }[]>`SELECT ST_NPoints(route::geometry)::int AS n FROM "Trip" WHERE id = ${t.id}`;
    expect(route[0].n).toBeGreaterThan(2);
  });

  it('floute les coordonnées pour les tiers, les révèle au conducteur et aux passagers acceptés', async () => {
    const own = await trips.create(driverId, tripInput({ departureAt: new Date(Date.now() + 60 * 3_600_000), origin: { lat: 6.373512, lng: 2.395547 } }));
    expect(own.originLat).toBeCloseTo(6.373512, 6);
    const stranger = await trips.detail(own.id, passengerId);
    expect(stranger.originLat).toBe(6.374);
    expect(stranger.vehicle.plate).toBeUndefined();
    await prisma.booking.create({ data: { tripId: own.id, passengerId, status: 'ACCEPTED' } });
    const accepted = await trips.detail(own.id, passengerId);
    expect(accepted.originLat).toBeCloseTo(6.373512, 6);
    expect(accepted.vehicle.plate).toBeDefined();
    await trips.cancel(driverId, own.id);
  });

  it('la recherche ne renvoie que des positions floutées', async () => {
    const hit = (await matching.search(passengerId, searchParams())).results.find((r) => r.driver.id === driverId)!;
    expect(Math.round(hit.origin.lat * 1000) / 1000).toBe(hit.origin.lat);
  });

  it('modification des places : refuse de passer sous les places réservées, de façon atomique', async () => {
    const t = await trips.create(driverId, tripInput({ departureAt: new Date(Date.now() + 70 * 3_600_000) }));
    await prisma.trip.update({ where: { id: t.id }, data: { seatsAvailable: 1 } }); // 2 places réservées
    await expect(trips.update(driverId, t.id, { seats: 1 })).rejects.toThrow('déjà réservées');
    const ok = await trips.update(driverId, t.id, { seats: 2 });
    expect(ok.seatsTotal).toBe(2);
    expect(ok.seatsAvailable).toBe(0);
    await expect(trips.update(driverId, t.id, { departureAt: new Date(Date.now() + 80 * 3_600_000) })).rejects.toThrow('horaire');
    await trips.cancel(driverId, t.id);
  });

  it('refuse un conducteur non éligible (dossier non vérifié)', async () => {
    await prisma.driver.create({ data: { userId: passengerId, verificationStatus: 'UNDER_REVIEW' } });
    await expect(trips.create(passengerId, tripInput())).rejects.toBeInstanceOf(ForbiddenException);
    await prisma.driver.delete({ where: { userId: passengerId } });
  });

  it('laisse le conducteur fixer librement son prix (aucun plafond, gratuit autorisé)', async () => {
    const free = await trips.create(driverId, tripInput({ fareXof: 0 }));
    expect(free.fareXof).toBe(0);
    expect((await trips.update(driverId, free.id, { fareXof: 49_000 })).fareXof).toBe(49_000);
    await expect(trips.update(driverId, free.id, { fareXof: -5 })).rejects.toThrow('entier');
  });

  it('trouve le trajet compatible avec un score expliqué', async () => {
    const { results } = await matching.search(passengerId, searchParams());
    const hit = results.find((r) => r.driver.id === driverId);
    expect(hit).toBeDefined();
    expect(hit!.score).toBeGreaterThan(70);
    expect(hit!.factors).toHaveLength(6);
    expect(hit!.factors.find((f) => f.code === 'proximity')!.label).toContain('m');
    expect(hit!.driver.verified).toBe(true);
  });

  it('ne propose pas un trajet dans le sens inverse', async () => {
    const { results, canCreateAlert } = await matching.search(
      passengerId,
      searchParams({ originLat: PORTO_NOVO.lat, originLng: PORTO_NOVO.lng, destLat: COTONOU.lat, destLng: COTONOU.lng }),
    );
    expect(results.filter((r) => r.driver.id === driverId)).toHaveLength(0);
    expect(typeof canCreateAlert).toBe('boolean');
  });

  it('respecte la plage horaire, le nombre de places et la distance à pied', async () => {
    const later = new Date(departAt.getTime() + 4 * 3_600_000);
    expect((await matching.search(passengerId, searchParams({ departAt: later }))).results.filter((r) => r.driver.id === driverId)).toHaveLength(0);
    expect((await matching.search(passengerId, searchParams({ seats: 4 }))).results.filter((r) => r.driver.id === driverId)).toHaveLength(0);
    const far = { originLat: 6.45, originLng: 2.3 }; // ≈ 11 km de l'axe
    expect((await matching.search(passengerId, searchParams(far))).results.filter((r) => r.driver.id === driverId)).toHaveLength(0);
  });

  it('exclut ses propres trajets et les conducteurs bloqués (dans les deux sens)', async () => {
    expect((await matching.search(driverId, searchParams())).results.filter((r) => r.driver.id === driverId)).toHaveLength(0);

    await prisma.block.create({ data: { blockerId: passengerId, blockedId: driverId } });
    expect((await matching.search(passengerId, searchParams())).results.filter((r) => r.driver.id === driverId)).toHaveLength(0);
    await prisma.block.deleteMany({ where: { blockerId: passengerId } });

    await prisma.block.create({ data: { blockerId: driverId, blockedId: passengerId } });
    expect((await matching.search(passengerId, searchParams())).results.filter((r) => r.driver.id === driverId)).toHaveLength(0);
    await prisma.block.deleteMany({ where: { blockerId: driverId } });
  });

  it('exclut un conducteur suspendu', async () => {
    await prisma.driver.update({ where: { userId: driverId }, data: { suspended: true } });
    expect((await matching.search(passengerId, searchParams())).results.filter((r) => r.driver.id === driverId)).toHaveLength(0);
    await prisma.driver.update({ where: { userId: driverId }, data: { suspended: false } });
  });

  it('annulation : trajet retiré de la recherche, passagers prévenus et réservations libérées', async () => {
    const t = await trips.create(otherDriverId, {
      ...tripInput(),
      vehicleId: (await prisma.vehicle.findFirstOrThrow({ where: { driverId: otherDriverId } })).id,
    });
    const booking = await prisma.booking.create({ data: { tripId: t.id, passengerId, status: 'ACCEPTED' } });

    const res = await trips.cancel(otherDriverId, t.id);
    expect(res.notified).toBe(1);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('CANCELLED');
    expect(await prisma.notification.count({ where: { userId: passengerId, dedupeKey: { startsWith: `trip-cancelled:${t.id}` }, channel: 'PUSH' } })).toBe(1);
    expect((await matching.search(passengerId, searchParams())).results.filter((r) => r.tripId === t.id)).toHaveLength(0);
    // Idempotent : une seconde annulation ne renotifie pas
    expect((await trips.cancel(otherDriverId, t.id)).notified).toBe(0);
  });

  it('trajets récurrents : génère la semaine, sans doublon à la relance', async () => {
    const created = await recurring.create(driverId, {
      originLabel: 'Cotonou',
      destinationLabel: 'Porto-Novo',
      origin: COTONOU,
      destination: PORTO_NOVO,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      departureTime: '07:30',
      seats: 2,
      vehicleId,
      preexistingDeclared: true,
    });
    expect(created.generated).toBeGreaterThanOrEqual(6);
    expect(await recurring.generateForRule(created.id)).toBe(0);
    const count = await prisma.trip.count({ where: { recurringId: created.id } });
    expect(count).toBe(created.generated);

    const off = await recurring.deactivate(driverId, created.id);
    expect(off.cancelledOccurrences).toBe(count);
  });

  it('trajets récurrents : un véhicule désactivé ne peut ni créer une règle ni en générer de nouvelles occurrences', async () => {
    const input = { originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO, weekdays: [1, 2, 3, 4, 5, 6, 7], departureTime: '07:30', seats: 2, vehicleId, preexistingDeclared: true };
    const rule = await recurring.create(driverId, input);
    await prisma.vehicle.update({ where: { id: vehicleId }, data: { active: false } });
    try {
      await expect(recurring.create(driverId, input)).rejects.toThrow();
      // Les occurrences futures déjà créées ne bougent pas, mais plus aucune nouvelle n'est générée.
      await prisma.trip.deleteMany({ where: { recurringId: rule.id, bookings: { none: {} } } });
      expect(await recurring.generateForRule(rule.id)).toBe(0);
      expect(await prisma.trip.count({ where: { recurringId: rule.id } })).toBe(0);
    } finally {
      await prisma.vehicle.update({ where: { id: vehicleId }, data: { active: true } });
    }
    expect((await recurring.generateForRule(rule.id))).toBeGreaterThanOrEqual(6);
    await recurring.deactivate(driverId, rule.id);
  });

  it('limite le nombre de publications sur 24 h (anti-détournement)', async () => {
    await settings.set('limits.tripsPer24h', 1);
    await expect(trips.create(driverId, tripInput({ departureAt: new Date(Date.now() + 50 * 3_600_000) }))).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    await prisma.setting.deleteMany({ where: { key: 'limits.tripsPer24h' } }); // retour aux valeurs par défaut
  });
});
