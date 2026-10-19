/** Revue de sécurité M3, L4, L8 : brouillons plafonnés, quota d'itinéraires, publications atomiques, alertes de recherche. */
import { UnprocessableEntityException } from '@nestjs/common';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Limites de création des trajets et des alertes (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const keys = ['limits.tripDrafts', 'limits.routeLookupsPerDay', 'limits.tripsPer24h'];

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
  });
  afterEach(async () => {
    for (const key of keys) await s.prisma.setting.deleteMany({ where: { key } });
    for (const key of keys) await s.settings.set(key, key === 'limits.tripsPer24h' ? 6 : key === 'limits.tripDrafts' ? 20 : 60).then(() => s.prisma.setting.deleteMany({ where: { key } }));
  });
  afterAll(async () => {
    await s.prisma.mapRouteUsage.deleteMany({ where: { userId: { in: fx.userIds } } });
    await s.prisma.savedSearch.deleteMany({ where: { userId: { in: fx.userIds } } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  it('plafonne les brouillons par conducteur', async () => {
    await s.settings.set('limits.tripDrafts', 2);
    const driver = await fx.user({ driver: true });
    await makeTrip(s, driver, { draft: true });
    await makeTrip(s, driver, { draft: true });
    await expect(makeTrip(s, driver, { draft: true })).rejects.toBeInstanceOf(UnprocessableEntityException);
    const other = await fx.user({ driver: true });
    await expect(makeTrip(s, other, { draft: true })).resolves.toMatchObject({ status: 'DRAFT' });
  });

  it('plafonne les calculs d’itinéraire facturés par utilisateur et par jour, sans compter les réponses en cache', async () => {
    await s.settings.set('limits.routeLookupsPerDay', 2);
    const driver = await fx.user({ driver: true });
    const at = (lat: number) => ({ lat, lng: 2.39 });
    await s.maps.route(at(6.1), at(6.2), { userId: driver.id });
    await s.maps.route(at(6.1), at(6.2), { userId: driver.id }); // en cache : gratuit
    await s.maps.route(at(6.3), at(6.4), { userId: driver.id });
    await expect(s.maps.route(at(6.5), at(6.6), { userId: driver.id })).rejects.toMatchObject({ status: 429 });
    await expect(s.maps.route(at(6.5), at(6.6), { userId: (await fx.user()).id })).resolves.toBeDefined();
  });

  it('deux publications simultanées ne dépassent pas le plafond de 24 h', async () => {
    await s.settings.set('limits.tripsPer24h', 2);
    const driver = await fx.user({ driver: true });
    await makeTrip(s, driver);
    const results = await Promise.allSettled([makeTrip(s, driver, { hours: 4 }), makeTrip(s, driver, { hours: 5 }), makeTrip(s, driver, { hours: 6 })]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await s.prisma.trip.count({ where: { driverId: driver.id, status: { not: 'DRAFT' } } })).toBe(2);
  });

  it('la publication d’un brouillon respecte aussi le plafond', async () => {
    await s.settings.set('limits.tripsPer24h', 1);
    const driver = await fx.user({ driver: true });
    await makeTrip(s, driver);
    const draft = await makeTrip(s, driver, { draft: true, fare: 1500 });
    await expect(s.lifecycle.publish(driver.id, draft.id)).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  describe('alertes de recherche (L4)', () => {
    const criteria = { origin: COTONOU, destination: PORTO_NOVO, departAt: hours(48).toISOString() };

    it('applique le plafond de 10 alertes sans course et supprime réellement une alerte', async () => {
      const user = await fx.user();
      const results = await Promise.allSettled(Array.from({ length: 14 }, () => s.alerts.create(user.id, criteria)));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(10);
      const alert = await s.prisma.savedSearch.findFirstOrThrow({ where: { userId: user.id } });
      await s.alerts.remove(user.id, alert.id);
      expect(await s.prisma.savedSearch.count({ where: { id: alert.id } })).toBe(0);
      await s.alerts.remove((await fx.user()).id, (await s.prisma.savedSearch.findFirstOrThrow({ where: { userId: user.id } })).id); // celle d'un autre : intacte
      expect(await s.prisma.savedSearch.count({ where: { userId: user.id } })).toBe(9);
    });

    it('une alerte défaillante n’interrompt pas les suivantes ; les alertes inactives anciennes sont purgées', async () => {
      const user = await fx.user();
      await s.prisma.savedSearch.create({ data: { userId: user.id, criteria: { origin: null, destination: null, departAt: hours(2).toISOString() } } });
      await s.prisma.savedSearch.create({ data: { userId: user.id, criteria: { origin: COTONOU, destination: PORTO_NOVO, departAt: hours(2).toISOString() }, createdAt: new Date(Date.now() + 60_000) } });
      const old = await s.prisma.savedSearch.create({ data: { userId: user.id, active: false, criteria: {}, createdAt: new Date(Date.now() - 40 * 86_400_000) } });
      await expect(s.alerts.run()).resolves.toBeGreaterThanOrEqual(0);
      expect(await s.prisma.savedSearch.count({ where: { id: old.id } })).toBe(0);
    });
  });
});
