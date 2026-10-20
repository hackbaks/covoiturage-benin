/** Multi-pays : pays, villes, corridors, réglages par pays, devise, fuseau — PostGIS réel. */
import { BadRequestException, ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { deleteTestCountries } from './helpers';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, hours, makeTrip } from './trips-helpers';
import { paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const PARAKOU = { lat: 9.3372, lng: 2.6303 };

run('Multi-pays (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const made = { countries: [] as string[] };
  let admin: { id: string };
  let cotonou: string;
  let portoNovo: string;
  let aller: string;
  let retour: string;

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    admin = await fx.admin('SUPER_ADMIN');
  });
  afterAll(async () => {
    try {
      await s.prisma.countrySetting.deleteMany({ where: { countryId: DEFAULT_COUNTRY_ID } });
      await s.prisma.setting.deleteMany({ where: { key: { in: ['limits.tripsPer24h'] } } });
      await fx.cleanup();
      await s.prisma.recurringTrip.deleteMany({ where: { corridorId: { in: [aller, retour].filter(Boolean) } } });
      await s.prisma.corridor.deleteMany({ where: { countryId: DEFAULT_COUNTRY_ID } });
      await s.prisma.city.deleteMany({ where: { countryId: DEFAULT_COUNTRY_ID } });
      await deleteTestCountries(s.prisma, made.countries);
    } finally {
      await s.prisma.$disconnect(); // sans cela, Jest ne rend pas la main si le nettoyage échoue
    }
  });

  describe('le Bénin par défaut', () => {
    it('est créé par la migration, actif, en XOF et à Porto-Novo', async () => {
      const bj = await s.countries.get(DEFAULT_COUNTRY_ID);
      expect(bj).toMatchObject({ isoCode: 'BJ', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo', status: 'ACTIVE' });
      expect((await s.countries.listActive()).map((c) => c.isoCode)).toContain('BJ');
    });

    it('rattache un nouvel utilisateur et ses trajets au Bénin, en XOF', async () => {
      const driver = await fx.user({ driver: true });
      const user = await s.prisma.user.findUniqueOrThrow({ where: { id: driver.id } });
      expect(user.countryId).toBe(DEFAULT_COUNTRY_ID);
      const trip = await makeTrip(s, driver, { fare: 1000 });
      expect(trip).toMatchObject({ countryId: DEFAULT_COUNTRY_ID, currencyCode: 'XOF', corridorId: null });
    });
  });

  describe('administration des pays', () => {
    it('refuse un code, une devise ou un fuseau invalides', async () => {
      const ok = { isoCode: 'TG', name: 'Togo', currencyCode: 'XOF', timezone: 'Africa/Lome' };
      await expect(s.countries.createCountry(admin.id, { ...ok, isoCode: 'tg' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.createCountry(admin.id, { ...ok, currencyCode: 'USD' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.createCountry(admin.id, { ...ok, timezone: 'Mars/Olympus' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.createCountry(admin.id, { ...ok, name: '  ' })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('crée un pays inactif, refuse un doublon, audite', async () => {
      const c = await s.countries.createCountry(admin.id, { isoCode: 'TG', name: 'Togo', currencyCode: 'XOF', timezone: 'Africa/Lome' });
      made.countries.push(c.id);
      expect(c.status).toBe('INACTIVE');
      expect((await s.countries.listActive()).map((x) => x.isoCode)).not.toContain('TG');
      await expect(s.countries.createCountry(admin.id, { isoCode: 'TG', name: 'Togo bis', currencyCode: 'XOF', timezone: 'Africa/Lome' })).rejects.toBeInstanceOf(ConflictException);
      expect(await s.prisma.auditLog.count({ where: { actorId: admin.id, action: 'COUNTRY_CREATED', targetId: c.id } })).toBe(1);
    });

    it('active et désactive avec un motif, jamais le dernier pays actif', async () => {
      const tg = made.countries[0];
      await s.countries.setCountryStatus(admin.id, tg, 'ACTIVE', 'Ouverture du pilote');
      expect((await s.countries.listActive()).map((x) => x.isoCode)).toEqual(expect.arrayContaining(['BJ', 'TG']));
      await s.countries.setCountryStatus(admin.id, tg, 'INACTIVE', 'Pause du pilote');
      // Le Bénin est maintenant le seul pays actif : on ne peut pas le fermer.
      await expect(s.countries.setCountryStatus(admin.id, DEFAULT_COUNTRY_ID, 'INACTIVE', 'Test de garde')).rejects.toBeInstanceOf(ConflictException);
      expect((await s.countries.get(DEFAULT_COUNTRY_ID)).status).toBe('ACTIVE');
    });

    it('un pays inactif ne publie pas, un pays actif facture dans sa devise', async () => {
      const cm = await s.countries.createCountry(admin.id, { isoCode: 'CM', name: 'Cameroun', currencyCode: 'XAF', timezone: 'Africa/Douala' });
      made.countries.push(cm.id);
      const driver = await fx.user({ driver: true });
      await s.prisma.user.update({ where: { id: driver.id }, data: { countryId: cm.id } });

      await expect(makeTrip(s, driver, { fare: 1000 })).rejects.toBeInstanceOf(UnprocessableEntityException);
      await s.countries.setCountryStatus(admin.id, cm.id, 'ACTIVE', 'Ouverture du pilote');
      const trip = await makeTrip(s, driver, { fare: 1000 });
      expect(trip).toMatchObject({ countryId: cm.id, currencyCode: 'XAF' });
      await s.countries.setCountryStatus(admin.id, cm.id, 'INACTIVE', 'Fin du test');
    });

    it('le paiement garde la devise du trajet', async () => {
      const cm = made.countries[1];
      await s.countries.setCountryStatus(admin.id, cm, 'ACTIVE', 'Réouverture du test');
      const kit = paymentKit(s, fx);
      const driver = await fx.user({ driver: true });
      await s.prisma.user.update({ where: { id: driver.id }, data: { countryId: cm } });
      const trip = await makeTrip(s, driver, { fare: 2000 });
      const { pax, booking } = await kit.book(trip.id);
      await kit.pay(pax, booking.id);
      const payment = await s.prisma.payment.findFirstOrThrow({ where: { bookingId: booking.id } });
      expect(payment.currencyCode).toBe('XAF');
      await s.countries.setCountryStatus(admin.id, cm, 'INACTIVE', 'Fin du test');
    });
  });

  describe('villes et corridors', () => {
    it('crée les villes, rejette les doublons', async () => {
      cotonou = (await s.countries.createCity(admin.id, DEFAULT_COUNTRY_ID, { name: 'Cotonou', latitude: COTONOU.lat, longitude: COTONOU.lng })).id;
      portoNovo = (await s.countries.createCity(admin.id, DEFAULT_COUNTRY_ID, { name: 'Porto-Novo', latitude: PORTO_NOVO.lat, longitude: PORTO_NOVO.lng })).id;
      const dup = s.countries.createCity(admin.id, DEFAULT_COUNTRY_ID, { name: 'cotonou', latitude: 1, longitude: 1 });
      await expect(dup).rejects.toBeInstanceOf(ConflictException);
      expect((await s.countries.listCities(DEFAULT_COUNTRY_ID)).map((c) => c.slug)).toEqual(['cotonou', 'porto-novo']);
    });

    it('un corridor naît fermé, est orienté, et ne mélange pas les pays', async () => {
      aller = (await s.countries.createCorridor(admin.id, DEFAULT_COUNTRY_ID, { originCityId: cotonou, destinationCityId: portoNovo })).id;
      expect((await s.prisma.corridor.findUniqueOrThrow({ where: { id: aller } })).status).toBe('INACTIVE');
      await expect(s.countries.createCorridor(admin.id, DEFAULT_COUNTRY_ID, { originCityId: cotonou, destinationCityId: portoNovo })).rejects.toBeInstanceOf(ConflictException);
      await expect(s.countries.createCorridor(admin.id, DEFAULT_COUNTRY_ID, { originCityId: cotonou, destinationCityId: cotonou })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.createCorridor(admin.id, made.countries[0], { originCityId: cotonou, destinationCityId: portoNovo })).rejects.toBeInstanceOf(BadRequestException);
      retour = (await s.countries.createCorridor(admin.id, DEFAULT_COUNTRY_ID, { originCityId: portoNovo, destinationCityId: cotonou })).id;
    });

    it('les corridors fermés restent invisibles du public, les ouverts apparaissent', async () => {
      expect(await s.countries.openCorridors(DEFAULT_COUNTRY_ID)).toEqual([]);
      await s.countries.setCorridorStatus(admin.id, aller, 'ACTIVE', 'Corridor pilote');
      const open = await s.countries.openCorridors(DEFAULT_COUNTRY_ID);
      expect(open).toHaveLength(1);
      expect(open[0]).toMatchObject({ id: aller, origin: { name: 'Cotonou' }, destination: { name: 'Porto-Novo' } });
    });

    it('on ne rouvre pas un corridor dont une ville est fermée', async () => {
      await s.countries.setCityStatus(admin.id, portoNovo, 'INACTIVE', 'Test de garde');
      await expect(s.countries.setCorridorStatus(admin.id, retour, 'ACTIVE', 'Retour pilote')).rejects.toBeInstanceOf(ConflictException);
      expect(await s.countries.openCorridors(DEFAULT_COUNTRY_ID)).toEqual([]); // la ville fermée masque aussi l'aller
      await s.countries.setCityStatus(admin.id, portoNovo, 'ACTIVE', 'Fin du test de garde');
      expect(await s.countries.openCorridors(DEFAULT_COUNTRY_ID)).toHaveLength(1);
    });
  });

  describe('corridor et publication', () => {
    it('un trajet sur un corridor ouvert est rattaché automatiquement', async () => {
      const driver = await fx.user({ driver: true });
      expect((await makeTrip(s, driver, { fare: 1000 })).corridorId).toBe(aller);
    });

    it('par défaut, un trajet hors corridor reste publiable (rien à configurer au départ)', async () => {
      const driver = await fx.user({ driver: true });
      const t = await s.trips.create(driver.id, {
        originLabel: 'Parakou', destinationLabel: 'Porto-Novo', origin: PARAKOU, destination: PORTO_NOVO,
        departureAt: hours(3), seats: 2, fareXof: 1000, vehicleId: driver.vehicleId, preexistingDeclared: true,
      });
      expect(t.corridorId).toBeNull();
    });

    describe('quand le pays rend le corridor obligatoire', () => {
      beforeAll(() => s.countries.setCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'corridors.required', true, 'Pilote sur corridors'));
      afterAll(() => s.countries.clearCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'corridors.required', 'Fin du test'));

      it('accepte le corridor ouvert, refuse le sens non ouvert et les axes inconnus', async () => {
        const driver = await fx.user({ driver: true });
        expect((await makeTrip(s, driver, { fare: 1000 })).corridorId).toBe(aller);
        await expect(
          s.trips.create(driver.id, {
            originLabel: 'Porto-Novo', destinationLabel: 'Cotonou', origin: PORTO_NOVO, destination: COTONOU,
            departureAt: hours(3), seats: 2, fareXof: 1000, vehicleId: driver.vehicleId, preexistingDeclared: true,
          }),
        ).rejects.toBeInstanceOf(UnprocessableEntityException); // le retour existe mais reste fermé
        await expect(
          s.trips.create(driver.id, {
            originLabel: 'Parakou', destinationLabel: 'Porto-Novo', origin: PARAKOU, destination: PORTO_NOVO,
            departureAt: hours(3), seats: 2, fareXof: 1000, vehicleId: driver.vehicleId, preexistingDeclared: true,
          }),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
      });

      it('un corridor demandé explicitement doit coller au trajet', async () => {
        const driver = await fx.user({ driver: true });
        await expect(
          s.trips.create(driver.id, {
            originLabel: 'Parakou', destinationLabel: 'Porto-Novo', origin: PARAKOU, destination: PORTO_NOVO,
            departureAt: hours(3), seats: 2, fareXof: 1000, vehicleId: driver.vehicleId, preexistingDeclared: true, corridorId: aller,
          }),
        ).rejects.toBeInstanceOf(UnprocessableEntityException);
      });

      it('un brouillon hors corridor est possible, mais sa publication est refusée', async () => {
        const driver = await fx.user({ driver: true });
        const draft = await s.trips.create(driver.id, {
          originLabel: 'Parakou', destinationLabel: 'Porto-Novo', origin: PARAKOU, destination: PORTO_NOVO,
          departureAt: hours(3), seats: 2, fareXof: 1000, vehicleId: driver.vehicleId, preexistingDeclared: true, draft: true,
        });
        expect(draft.status).toBe('DRAFT');
        await expect(s.lifecycle.publish(driver.id, draft.id)).rejects.toBeInstanceOf(UnprocessableEntityException);
      });

      it('la fermeture du corridor bloque aussi la publication d’un brouillon qui le visait', async () => {
        const driver = await fx.user({ driver: true });
        const draft = await makeTrip(s, driver, { draft: true, fare: 1000 });
        await s.countries.setCorridorStatus(admin.id, aller, 'INACTIVE', 'Fermeture temporaire');
        await expect(s.lifecycle.publish(driver.id, draft.id)).rejects.toBeInstanceOf(UnprocessableEntityException);
        await s.countries.setCorridorStatus(admin.id, aller, 'ACTIVE', 'Réouverture');
        expect((await s.lifecycle.publish(driver.id, draft.id)).corridorId).toBe(aller);
      });

      it('les occurrences d’un trajet récurrent s’arrêtent avec le corridor', async () => {
        const driver = await fx.user({ driver: true });
        const rule = await s.recurring.create(driver.id, {
          originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
          weekdays: [1, 2, 3, 4, 5, 6, 7], departureTime: '07:30', seats: 2, fareXof: 1000, vehicleId: driver.vehicleId, preexistingDeclared: true,
        } as never);
        expect(rule.generated).toBeGreaterThan(0);
        const occ = await s.prisma.trip.findFirstOrThrow({ where: { recurringId: rule.id } });
        expect(occ).toMatchObject({ corridorId: aller, countryId: DEFAULT_COUNTRY_ID, currencyCode: 'XOF' });

        await s.prisma.trip.deleteMany({ where: { recurringId: rule.id } });
        await s.countries.setCorridorStatus(admin.id, aller, 'INACTIVE', 'Fermeture temporaire');
        expect(await s.recurring.generateForRule(rule.id)).toBe(0);
        await s.countries.setCorridorStatus(admin.id, aller, 'ACTIVE', 'Réouverture');
        expect(await s.recurring.generateForRule(rule.id)).toBeGreaterThan(0);
      });
    });
  });

  describe('réglages par pays', () => {
    it('le réglage du pays prime sur le global, qui prime sur le défaut', async () => {
      expect(await s.settings.maxTripsPer24h(DEFAULT_COUNTRY_ID)).toBe(6);
      await s.settings.set('limits.tripsPer24h', 5);
      expect(await s.settings.maxTripsPer24h(DEFAULT_COUNTRY_ID)).toBe(5);
      await s.countries.setCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 1, 'Pilote prudent');
      expect(await s.settings.maxTripsPer24h(DEFAULT_COUNTRY_ID)).toBe(1);
      expect(await s.settings.maxTripsPer24h()).toBe(5); // sans pays : le global
      await s.countries.clearCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 'Retour au global');
      expect(await s.settings.maxTripsPer24h(DEFAULT_COUNTRY_ID)).toBe(5);
    });

    it('la limite de publications du pays s’applique vraiment', async () => {
      await s.countries.setCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 1, 'Pilote prudent');
      const driver = await fx.user({ driver: true });
      await makeTrip(s, driver, { fare: 1000 });
      await expect(makeTrip(s, driver, { fare: 1000, hours: 5 })).rejects.toBeInstanceOf(UnprocessableEntityException);
      await s.countries.clearCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 'Fin du test');
    });

    it('valide la valeur, exige un motif, audite, refuse les clés inconnues', async () => {
      await expect(s.countries.setCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 0, 'Valeur trop basse')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.setCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 3, '')).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.countries.setCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'inconnu', 3, 'Motif valable')).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.countries.clearCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 'Rien à retirer')).rejects.toBeInstanceOf(NotFoundException);
      await s.countries.setCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 3, 'Réglage valide');
      const log = await s.prisma.auditLog.findFirstOrThrow({ where: { actorId: admin.id, action: 'COUNTRY_SETTING_CHANGED' }, orderBy: { createdAt: 'desc' } });
      expect(log.metadata).toMatchObject({ key: 'limits.tripsPer24h', after: 3, reason: 'Réglage valide' });
      await s.countries.clearCountrySetting(admin.id, DEFAULT_COUNTRY_ID, 'limits.tripsPer24h', 'Fin du test');
    });
  });
});
