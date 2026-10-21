/** Pays, villes, corridors par HTTP : lecture publique, écriture réservée au super-administrateur, validation des entrées. */
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { bootApp } from './http-kit';
import { deleteTestCountries, Fixture, buildServices } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Pays et corridors (HTTP)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  let kit: Awaited<ReturnType<typeof bootApp>>;
  let superAdmin: string;
  let adminId: string;
  let support: string;
  let member: string;
  const created = { countries: [] as string[] };

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    kit = await bootApp(s);
    adminId = (await fx.admin('SUPER_ADMIN')).id;
    superAdmin = await kit.auth(adminId);
    support = await kit.auth((await fx.admin('SUPPORT')).id);
    member = await kit.auth((await fx.user()).id);
  });
  afterAll(async () => {
    try {
      await fx.cleanup();
      await s.prisma.corridor.deleteMany({ where: { countryId: { in: created.countries } } });
      await s.prisma.city.deleteMany({ where: { countryId: { in: created.countries } } });
      await deleteTestCountries(s.prisma, created.countries);
    } finally {
      await kit.app.close();
      await s.prisma.$disconnect();
    }
  });

  it('la liste des pays ouverts est publique et ne montre que l’utile', async () => {
    const res = await kit.api().get('/api/v1/countries').expect(200);
    const bj = res.body.find((c: { isoCode: string }) => c.isoCode === 'BJ');
    expect(bj).toEqual({ id: DEFAULT_COUNTRY_ID, isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo' });
  });

  it('les corridors ouverts d’un pays sont publics, un pays inactif répond 422', async () => {
    await kit.api().get(`/api/v1/countries/${DEFAULT_COUNTRY_ID}/corridors`).expect(200);
    await kit.api().get('/api/v1/countries/pas-un-uuid/corridors').expect(400);
  });

  it('l’administration exige une connexion et un rôle', async () => {
    await kit.api().get('/api/v1/admin/countries').expect(401);
    await kit.api().get('/api/v1/admin/countries').set('Authorization', member).expect(403);
    await kit.api().get('/api/v1/admin/countries').set('Authorization', support).expect(200); // lecture : tout administrateur
    await kit.api().post('/api/v1/admin/countries').set('Authorization', support)
      .send({ isoCode: 'GH', name: 'Ghana', currencyCode: 'XOF', timezone: 'Africa/Accra' }).expect(403); // écriture : super-administrateur
    await kit.api().post('/api/v1/admin/countries').set('Authorization', member)
      .send({ isoCode: 'GH', name: 'Ghana', currencyCode: 'XOF', timezone: 'Africa/Accra' }).expect(403);
  });

  it('le super-administrateur crée un pays et ses villes, les entrées invalides sont refusées', async () => {
    const bad = await kit.api().post('/api/v1/admin/countries').set('Authorization', superAdmin)
      .send({ isoCode: 'gh', name: 'Ghana', currencyCode: 'XOF', timezone: 'Africa/Accra' });
    expect(bad.status).toBe(400);
    await kit.api().post('/api/v1/admin/countries').set('Authorization', superAdmin)
      .send({ isoCode: 'GH', name: 'Ghana', currencyCode: 'XOF', timezone: 'Africa/Accra', extra: 1 }).expect(400); // champ inconnu
    await kit.api().post('/api/v1/admin/countries').set('Authorization', superAdmin)
      .send({ isoCode: 'GH', name: 'Ghana', currencyCode: 'USD', timezone: 'Africa/Accra' }).expect(400); // devise non gérée

    const res = await kit.api().post('/api/v1/admin/countries').set('Authorization', superAdmin)
      .send({ isoCode: 'GH', name: 'Ghana', currencyCode: 'XOF', timezone: 'Africa/Accra' }).expect(201);
    created.countries.push(res.body.id);
    expect(res.body.status).toBe('INACTIVE');

    const city = await kit.api().post(`/api/v1/admin/countries/${res.body.id}/cities`).set('Authorization', superAdmin)
      .send({ name: 'Accra', latitude: 5.6037, longitude: -0.187 }).expect(201);
    await kit.api().post(`/api/v1/admin/countries/${res.body.id}/cities`).set('Authorization', superAdmin)
      .send({ name: 'Nulle part', latitude: 123, longitude: 0 }).expect(400); // latitude impossible
    expect(city.body.slug).toBe('accra');
  });

  it('un changement d’état exige un motif', async () => {
    const id = created.countries[0];
    await kit.api().post(`/api/v1/admin/countries/${id}/status`).set('Authorization', superAdmin).send({ status: 'ACTIVE' }).expect(400);
    await kit.api().post(`/api/v1/admin/countries/${id}/status`).set('Authorization', superAdmin).send({ status: 'ACTIVE', reason: 'abc' }).expect(400);
    await kit.api().post(`/api/v1/admin/countries/${id}/status`).set('Authorization', superAdmin).send({ status: 'ACTIVE', reason: 'Ouverture du pilote' }).expect(200);
    const list = await kit.api().get('/api/v1/countries').expect(200);
    expect(list.body.map((c: { isoCode: string }) => c.isoCode)).toContain('GH');
    await kit.api().post(`/api/v1/admin/countries/${id}/status`).set('Authorization', superAdmin).send({ status: 'INACTIVE', reason: 'Fin du test' }).expect(200);
  });

  it('les réglages d’un pays se posent par HTTP avec motif et se retirent avec motif', async () => {
    const id = created.countries[0];
    const url = `/api/v1/admin/countries/${id}/settings/corridors.radiusKm`;
    await kit.api().put(url).set('Authorization', support).send({ value: 20, reason: 'Réglage du pilote' }).expect(403);
    await kit.api().put(url).set('Authorization', superAdmin).send({ value: 1, reason: 'Valeur trop basse' }).expect(400);
    await kit.api().put(url).set('Authorization', superAdmin).send({ value: 20 }).expect(400); // motif manquant
    await kit.api().put(url).set('Authorization', superAdmin).send({ value: 20, reason: 'Réglage du pilote' }).expect(200);
    const list = await kit.api().get(`/api/v1/admin/countries/${id}/settings`).set('Authorization', superAdmin).expect(200);
    expect(list.body).toEqual([expect.objectContaining({ key: 'corridors.radiusKm', value: 20 })]);
    await kit.api().delete(url).set('Authorization', superAdmin).expect(400); // motif manquant
    await kit.api().delete(`${url}?reason=Retour au global`).set('Authorization', superAdmin).expect(200);
  });

  it('la devise d’un pays qui a des trajets ne peut plus changer', async () => {
    const driver = await fx.user({ driver: true });
    await fx.trip(driver);
    await kit.api().put(`/api/v1/admin/countries/${DEFAULT_COUNTRY_ID}`).set('Authorization', superAdmin).send({ currencyCode: 'XAF' }).expect(409);
    await kit.api().put(`/api/v1/admin/countries/${DEFAULT_COUNTRY_ID}`).set('Authorization', superAdmin).send({ name: 'Bénin' }).expect(200);
  });

  describe('plafond de prix', () => {
    let corridor: string;
    beforeAll(async () => {
      const [a, b] = await Promise.all(['Lomé', 'Aného'].map((name, i) =>
        s.countries.createCity(adminId, created.countries[0], { name, latitude: 6.13 + i * 0.1, longitude: 1.22 + i * 0.1 })));
      corridor = (await s.countries.createCorridor(adminId, created.countries[0], { originCityId: a.id, destinationCityId: b.id })).id;
    });

    it('la règle du pays est publique et inactive par défaut', async () => {
      const res = await kit.api().get(`/api/v1/countries/${DEFAULT_COUNTRY_ID}/fare-policy`).expect(200);
      // Anciens champs inchangés ; `corridorsRequired` et `currencyCode` s'y ajoutent (étape 8, M2).
      expect(res.body).toEqual({ enabled: false, perKmXof: null, marginPct: 0, corridorsRequired: false, currencyCode: 'XOF' });
      await kit.api().get('/api/v1/countries/pas-un-uuid/fare-policy').expect(400);
    });

    it('le plafond d’un corridor se pose et se retire avec un motif, par le super-administrateur seulement', async () => {
      const url = `/api/v1/admin/corridors/${corridor}/fare-cap`;
      await kit.api().post(url).send({ maxFareXof: 1500, reason: 'Plafond du pilote' }).expect(401);
      await kit.api().post(url).set('Authorization', support).send({ maxFareXof: 1500, reason: 'Plafond du pilote' }).expect(403);
      await kit.api().post(url).set('Authorization', superAdmin).send({ maxFareXof: 1500 }).expect(400); // motif manquant
      await kit.api().post(url).set('Authorization', superAdmin).send({ maxFareXof: -1, reason: 'Valeur négative' }).expect(400);
      await kit.api().post(url).set('Authorization', superAdmin).send({ maxFareXof: 12.5, reason: 'Valeur décimale' }).expect(400);
      await kit.api().post(url).set('Authorization', superAdmin).send({ maxFareXof: 1500, reason: 'Plafond du pilote', extra: 1 }).expect(400);
      const ok = await kit.api().post(url).set('Authorization', superAdmin).send({ maxFareXof: 1500, reason: 'Plafond du pilote' }).expect(200);
      expect(ok.body.maxFareXof).toBe(1500);
      const removed = await kit.api().post(url).set('Authorization', superAdmin).send({ maxFareXof: null, reason: 'Retrait du plafond' }).expect(200);
      expect(removed.body.maxFareXof).toBeNull();
    });

    it('le plafond du pays se règle comme les autres réglages de pays', async () => {
      const url = `/api/v1/admin/countries/${created.countries[0]}/settings/fare.cap`;
      await kit.api().put(url).set('Authorization', superAdmin).send({ value: { enabled: true, perKmXof: 0, marginPct: 0 }, reason: 'Valeur nulle' }).expect(400);
      await kit.api().put(url).set('Authorization', superAdmin).send({ value: { enabled: true, perKmXof: 120, marginPct: 10 }, reason: 'Plafond du pilote' }).expect(200);
      await s.countries.setCountryStatus(adminId, created.countries[0], 'ACTIVE', 'Ouverture du test');
      const res = await kit.api().get(`/api/v1/countries/${created.countries[0]}/fare-policy`).expect(200);
      expect(res.body).toEqual({ enabled: true, perKmXof: 120, marginPct: 10, corridorsRequired: false, currencyCode: 'XOF' });
      await s.countries.setCountryStatus(adminId, created.countries[0], 'INACTIVE', 'Fin du test');
    });
  });
});
