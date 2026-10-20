/** Plafond de prix (partage de frais) : inactif par défaut, par kilomètre, par corridor, par pays — PostGIS réel. */
import { BadRequestException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { deleteTestCountries } from './helpers';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const BJ = DEFAULT_COUNTRY_ID;

run('Plafond de prix (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  let admin: { id: string };
  let distanceM: number;
  let perKm100: number; // plafond à 100 FCFA/km sur Cotonou → Porto-Novo
  let corridorId: string;
  const extraCountries: string[] = [];

  const cap = (o: Partial<{ enabled: boolean; perKmXof: number | null; marginPct: number }> = {}) =>
    s.settings.set('fare.cap', { enabled: true, perKmXof: 100, marginPct: 0, ...o }, BJ);
  const tripAt = async (driver: { id: string; vehicleId: string }, fare: number, extra: object = {}) => makeTrip(s, driver, { fare, ...extra });
  const expectCapError = async (p: Promise<unknown>, capXof: number | null) => {
    const e: any = await p.catch((x) => x);
    expect(e).toBeInstanceOf(UnprocessableEntityException);
    expect(e.getResponse()).toMatchObject({ code: 'FARE_ABOVE_CAP', capXof });
  };

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    admin = await fx.admin('SUPER_ADMIN');
    distanceM = Math.round((await s.maps.route(COTONOU, PORTO_NOVO)).distanceM);
    perKm100 = Math.floor((distanceM / 1000) * 100);
  });
  afterEach(() => s.settings.clearForCountry('fare.cap', BJ));
  afterAll(async () => {
    try {
      await s.settings.clearForCountry('fare.cap', BJ);
      await s.prisma.countrySetting.deleteMany({ where: { countryId: BJ, key: { in: ['corridors.required'] } } });
      await fx.cleanup();
      await s.prisma.recurringTrip.deleteMany({ where: { corridorId: { not: null } } });
      await s.prisma.corridor.deleteMany({ where: { countryId: BJ } });
      await s.prisma.city.deleteMany({ where: { countryId: BJ } });
      await deleteTestCountries(s.prisma, extraCountries);
    } finally {
      await s.prisma.$disconnect();
    }
  });

  describe('par défaut', () => {
    it('le prix reste libre : aucun plafond tant que rien n’est configuré', async () => {
      const driver = await fx.user({ driver: true });
      expect((await tripAt(driver, 500_000)).fareXof).toBe(500_000);
      expect(await s.settings.fareCap(BJ)).toEqual({ enabled: false, perKmXof: null, marginPct: 0 });
    });

    it('activé sans valeur : toujours aucun plafond', async () => {
      await cap({ perKmXof: null });
      const driver = await fx.user({ driver: true });
      expect((await tripAt(driver, 500_000)).fareXof).toBe(500_000);
    });

    it('désactivé : la valeur configurée n’est pas appliquée', async () => {
      await cap({ enabled: false });
      const driver = await fx.user({ driver: true });
      expect((await tripAt(driver, 500_000)).fareXof).toBe(500_000);
    });
  });

  describe('plafond au kilomètre', () => {
    it('refuse un prix au-dessus du plafond, accepte le plafond exact et la gratuité', async () => {
      await cap();
      const driver = await fx.user({ driver: true });
      await expectCapError(tripAt(driver, perKm100 + 1), perKm100);
      expect((await tripAt(driver, perKm100, { hours: 4 })).fareXof).toBe(perKm100);
      expect((await tripAt(driver, 0, { hours: 5 })).fareXof).toBe(0);
    });

    it('la marge relève le plafond', async () => {
      await cap({ marginPct: 50 });
      const driver = await fx.user({ driver: true });
      const withMargin = Math.floor((distanceM / 1000) * 100 * 1.5);
      expect((await tripAt(driver, withMargin)).fareXof).toBe(withMargin);
      await expectCapError(tripAt(driver, withMargin + 1, { hours: 4 }), withMargin);
    });

    it('le prix suggéré par défaut (sans prix saisi) n’est jamais refusé tant que le plafond le couvre', async () => {
      await cap({ perKmXof: 10_000 });
      const driver = await fx.user({ driver: true });
      const t = await s.trips.create(driver.id, {
        originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
        departureAt: hours(3), seats: 2, vehicleId: driver.vehicleId, preexistingDeclared: true,
      });
      expect(t.fareXof).toBe(t.suggestedFareXof);
    });
  });

  describe('modification, brouillon, publication', () => {
    it('modifier le prix d’un trajet publié est contrôlé', async () => {
      const driver = await fx.user({ driver: true });
      const t = await tripAt(driver, 1000);
      await cap();
      await expectCapError(s.trips.update(driver.id, t.id, { fareXof: perKm100 + 1 }), perKm100);
      expect((await s.trips.update(driver.id, t.id, { fareXof: perKm100 })).fareXof).toBe(perKm100);
    });

    it('un brouillon n’est contrôlé qu’à la publication', async () => {
      await cap();
      const driver = await fx.user({ driver: true });
      const draft = await tripAt(driver, perKm100 + 500, { draft: true });
      expect(draft.status).toBe('DRAFT');
      await expectCapError(s.lifecycle.publish(driver.id, draft.id), perKm100);
      await s.trips.update(driver.id, draft.id, { fareXof: perKm100 });
      expect((await s.lifecycle.publish(driver.id, draft.id)).status).toBe('SCHEDULED');
    });

    it('un brouillon enregistré avant le plafond est refusé à la publication si le plafond le dépasse', async () => {
      const driver = await fx.user({ driver: true });
      const draft = await tripAt(driver, 100_000, { draft: true });
      await cap();
      await expectCapError(s.lifecycle.publish(driver.id, draft.id), perKm100);
    });

    it('un trajet d’avant la distance figée retombe sur la longueur de son tracé', async () => {
      const driver = await fx.user({ driver: true });
      const t = await tripAt(driver, 1000);
      await s.prisma.trip.update({ where: { id: t.id }, data: { distanceM: null } });
      expect(Math.abs((await s.trips.tripDistanceM(t.id)) - distanceM)).toBeLessThan(distanceM * 0.5);
      await cap({ perKmXof: 1 });
      const e: any = await s.trips.update(driver.id, t.id, { fareXof: 100_000 }).catch((x) => x);
      expect(e).toBeInstanceOf(UnprocessableEntityException);
      expect(e.getResponse().capXof).toBeGreaterThan(0);
    });

    it('un trajet déjà publié n’est pas touché quand on active le plafond', async () => {
      const driver = await fx.user({ driver: true });
      const t = await tripAt(driver, 100_000);
      await cap();
      expect((await s.trips.detail(t.id, driver.id)).fareXof).toBe(100_000);
    });
  });

  describe('plafond par corridor', () => {
    beforeAll(async () => {
      const a = await s.countries.createCity(admin.id, BJ, { name: 'Cotonou', latitude: COTONOU.lat, longitude: COTONOU.lng });
      const b = await s.countries.createCity(admin.id, BJ, { name: 'Porto-Novo', latitude: PORTO_NOVO.lat, longitude: PORTO_NOVO.lng });
      corridorId = (await s.countries.createCorridor(admin.id, BJ, { originCityId: a.id, destinationCityId: b.id })).id;
      await s.countries.setCorridorStatus(admin.id, corridorId, 'ACTIVE', 'Corridor pilote');
    });
    afterEach(() => s.countries.setCorridorFareCap(admin.id, corridorId, null, 'Retour au plafond du pays'));

    it('prime sur le plafond au kilomètre, plus bas comme plus haut', async () => {
      await cap(); // km : perKm100
      const driver = await fx.user({ driver: true });
      await s.countries.setCorridorFareCap(admin.id, corridorId, 800, 'Corridor à tarif encadré');
      await expectCapError(tripAt(driver, 801), 800);
      expect((await tripAt(driver, 800, { hours: 4 })).corridorId).toBe(corridorId);

      await s.countries.setCorridorFareCap(admin.id, corridorId, perKm100 + 1000, 'Corridor plus permissif');
      expect((await tripAt(driver, perKm100 + 1000, { hours: 5 })).fareXof).toBe(perKm100 + 1000);
    });

    it('sans le plafond du pays activé, le plafond du corridor reste sans effet', async () => {
      const driver = await fx.user({ driver: true });
      await s.countries.setCorridorFareCap(admin.id, corridorId, 800, 'Corridor à tarif encadré');
      expect((await tripAt(driver, 50_000)).fareXof).toBe(50_000);
    });

    it('un plafond de corridor suffit, sans plafond au kilomètre', async () => {
      await cap({ perKmXof: null });
      const driver = await fx.user({ driver: true });
      await s.countries.setCorridorFareCap(admin.id, corridorId, 1200, 'Plafond du corridor seul');
      await expectCapError(tripAt(driver, 1201), 1200);
    });

    it('valide la valeur, exige l’existence du corridor, audite', async () => {
      await expect(s.countries.setCorridorFareCap(admin.id, corridorId, -1, 'Valeur invalide')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.setCorridorFareCap(admin.id, corridorId, 12.5, 'Valeur invalide')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.setCorridorFareCap(admin.id, corridorId, 2_000_000, 'Valeur invalide')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.setCorridorFareCap(admin.id, '00000000-0000-4000-8000-0000000000ff', 100, 'Introuvable')).rejects.toBeInstanceOf(NotFoundException);
      await s.countries.setCorridorFareCap(admin.id, corridorId, 900, 'Plafond audité');
      const log = await s.prisma.auditLog.findFirstOrThrow({ where: { actorId: admin.id, action: 'CORRIDOR_FARE_CAP_CHANGED' }, orderBy: { createdAt: 'desc' } });
      expect(log.metadata).toMatchObject({ before: null, after: 900, reason: 'Plafond audité' });
    });

    it('les corridors ouverts exposent leur plafond', async () => {
      await s.countries.setCorridorFareCap(admin.id, corridorId, 900, 'Plafond visible');
      expect((await s.countries.openCorridors(BJ))[0]).toMatchObject({ id: corridorId, maxFareXof: 900 });
    });
  });

  describe('trajets récurrents', () => {
    const rule = (driver: { id: string; vehicleId: string }, fare: number) =>
      s.recurring.create(driver.id, {
        originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
        weekdays: [1, 2, 3, 4, 5, 6, 7], departureTime: '07:30', seats: 2, fareXof: fare, vehicleId: driver.vehicleId, preexistingDeclared: true,
      } as never);

    it('refuse une règle au-dessus du plafond', async () => {
      await cap();
      const driver = await fx.user({ driver: true });
      await expectCapError(rule(driver, perKm100 + 1), perKm100);
      expect((await rule(driver, perKm100)).generated).toBeGreaterThan(0);
    });

    it('arrête les nouvelles occurrences quand le plafond devient plus strict', async () => {
      const driver = await fx.user({ driver: true });
      const created = await rule(driver, 5000);
      expect(created.generated).toBeGreaterThan(0);
      await s.prisma.trip.deleteMany({ where: { recurringId: created.id } });
      await cap();
      expect(await s.recurring.generateForRule(created.id)).toBe(0);
      await s.settings.clearForCountry('fare.cap', BJ);
      expect(await s.recurring.generateForRule(created.id)).toBeGreaterThan(0);
    });
  });

  describe('par pays', () => {
    it('le réglage du pays prime sur le global ; un autre pays n’est pas touché', async () => {
      await s.settings.set('fare.cap', { enabled: true, perKmXof: 100, marginPct: 0 }); // global
      try {
        const driver = await fx.user({ driver: true });
        await expectCapError(tripAt(driver, perKm100 + 1), perKm100);
        await s.settings.set('fare.cap', { enabled: false, perKmXof: null, marginPct: 0 }, BJ); // le pays se libère
        expect((await tripAt(driver, 500_000, { hours: 4 })).fareXof).toBe(500_000);
      } finally {
        await s.prisma.setting.deleteMany({ where: { key: 'fare.cap' } });
        await s.settings.clearForCountry('fare.cap', BJ);
      }
    });

    it('valide le réglage à l’enregistrement (motif, bornes) et le rend public', async () => {
      await expect(s.countries.setCountrySetting(admin.id, BJ, 'fare.cap', { enabled: true, perKmXof: 0, marginPct: 0 }, 'Valeur nulle')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.setCountrySetting(admin.id, BJ, 'fare.cap', { enabled: true, perKmXof: 100, marginPct: 500 }, 'Marge trop forte')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.setCountrySetting(admin.id, BJ, 'fare.cap', { enabled: true, perKmXof: 100 }, 'Marge manquante')).rejects.toBeInstanceOf(BadRequestException);
      await s.countries.setCountrySetting(admin.id, BJ, 'fare.cap', { enabled: true, perKmXof: 150, marginPct: 10 }, 'Plafond du pilote');
      expect(await s.countries.farePolicy(BJ)).toEqual({ enabled: true, perKmXof: 150, marginPct: 10 });
      await s.countries.clearCountrySetting(admin.id, BJ, 'fare.cap', 'Fin du test');
      expect(await s.countries.farePolicy(BJ)).toEqual({ enabled: false, perKmXof: null, marginPct: 0 });
    });
  });
});
