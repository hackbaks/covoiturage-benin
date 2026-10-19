/** Spécification 6 : preuves complémentaires (champs facultatifs, publication immédiate, modification, statuts). */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Spécification 6 : publication libre (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    await s.settings.set('payments.enabled', false);
  });
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: 'payments.enabled' } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });
  const searchIds = async (userId: string) =>
    (await s.matching.search(userId, {
      originLat: COTONOU.lat, originLng: COTONOU.lng, destLat: PORTO_NOVO.lat, destLng: PORTO_NOVO.lng,
      departAt: hours(3), windowMin: 120, seats: 1, maxWalkM: 1500,
    }, { log: false })).results.map((r) => r.tripId);

  it('6.1/6.2 : publication directe avec les seuls champs obligatoires, visible aussitôt dans la recherche', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await s.trips.create(driver.id, {
      originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
      departureAt: hours(3), seats: 2, fareXof: 1500, vehicleId: driver.vehicleId, preexistingDeclared: true,
    });
    expect(trip.status).toBe('SCHEDULED');
    expect(trip.notes).toBeNull();
    expect(trip.preferences).toBeNull();
    expect(trip.waypoints).toEqual([]);
    expect(await searchIds(pax.id)).toContain(trip.id);
  });

  it('6.1 : un véhicule qui n’est pas celui du conducteur est refusé', async () => {
    const [a, b] = [await fx.user({ driver: true }), await fx.user({ driver: true })];
    await expect(makeTrip(s, { id: a.id, vehicleId: b.vehicleId })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('6.1 : le prix 0 (gratuit) est accepté, un prix négatif refusé', async () => {
    const driver = await fx.user({ driver: true });
    expect((await makeTrip(s, driver, { fare: 0 })).fareXof).toBe(0);
    await expect(makeTrip(s, driver, { fare: -5 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('6.5 : la date ne peut être déplacée au-delà de 90 jours', async () => {
    const driver = await fx.user({ driver: true });
    const trip = await makeTrip(s, driver);
    await expect(s.trips.update(driver.id, trip.id, { departureAt: hours(24 * 200) })).rejects.toBeInstanceOf(BadRequestException);
    expect((await s.trips.update(driver.id, trip.id, { departureAt: hours(30) })).id).toBe(trip.id);
  });

  it('6.5 : un trajet annulé ou archivé ne se modifie plus, un autre conducteur ne peut ni modifier ni supprimer', async () => {
    const [a, b] = [await fx.user({ driver: true }), await fx.user({ driver: true })];
    const trip = await makeTrip(s, a);
    await expect(s.trips.update(b.id, trip.id, { notes: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(s.lifecycle.remove(b.id, trip.id)).rejects.toBeInstanceOf(NotFoundException);
    await s.trips.cancel(a.id, trip.id);
    await expect(s.trips.update(a.id, trip.id, { notes: 'x' })).rejects.toBeInstanceOf(ConflictException);
    await s.lifecycle.archive(a.id, trip.id);
    await expect(s.trips.update(a.id, trip.id, { notes: 'x' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('6.3 : statuts Actif, Complet, Annulé visibles dans la liste du conducteur', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await makeTrip(s, driver, { seats: 1 });
    const b = await s.bookings.create(pax.id, { tripId: trip.id, seats: 1 });
    await s.bookings.accept(driver.id, b.id);
    const full = (await s.lifecycle.list(driver.id, {})).items.find((t) => t.id === trip.id)!;
    expect(full).toMatchObject({ status: 'SCHEDULED', full: true, phase: 'UPCOMING' });
    await s.trips.cancel(driver.id, trip.id);
    const cancelled = (await s.lifecycle.list(driver.id, {})).items.find((t) => t.id === trip.id)!;
    expect(cancelled).toMatchObject({ status: 'CANCELLED', full: false });
  });
});
