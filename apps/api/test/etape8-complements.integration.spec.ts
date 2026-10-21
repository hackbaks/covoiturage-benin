/**
 * Étape 8, compléments (docs/ETAPE8_CONTRATS_API.md, section « Compléments ») — vraie base PostgreSQL/PostGIS, vraie application HTTP :
 * champs ajoutés aux écrans du back-office et du site, avec contrôle de non-régression des anciennes réponses.
 */
import { SettingsService } from '../src/settings/settings.service';
import { AdminDriversService } from '../src/admin/admin-drivers.service';
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { DRIVER_STATUSES, driverStatusOf } from '../src/drivers/driver-status';
import { deleteTestCountries, resetPolicyVersions } from './helpers';
import { bootApp } from './http-kit';
import { paymentKit } from './payments.helpers';
import { Fixture, buildTripServices, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const DAY = 86_400_000;
const BJ = DEFAULT_COUNTRY_ID;

run('Étape 8 : compléments d’API', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const adminDrivers = new AdminDriversService(s.prisma, s.storage, s.audit, s.settings, s.trips);
  let kit: Awaited<ReturnType<typeof bootApp>>;
  let appSettings: SettingsService;
  let superAdmin: { id: string };
  const tok: Record<'super' | 'verification' | 'support' | 'moderation' | 'finance', string> = {} as never;
  const countries: string[] = [];
  const cityIds: string[] = [];
  const corridorIds: string[] = [];
  let ne: { id: string };

  const get = (path: string, auth?: string) => (auth ? kit.api().get(`/api/v1${path}`).set('Authorization', auth) : kit.api().get(`/api/v1${path}`));
  const post = (path: string, auth: string, body: unknown) => kit.api().post(`/api/v1${path}`).set('Authorization', auth).send(body as object);

  jest.setTimeout(240_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    // Réglages laissés par un autre fichier de test : on repart des valeurs par défaut.
    await s.prisma.setting.deleteMany({ where: { key: { in: ['limits.tripsPer24h', 'booking.responseHours'] } } });
    kit = await bootApp(s);
    appSettings = kit.app.get(SettingsService);
    superAdmin = await fx.admin('SUPER_ADMIN');
    tok.super = await kit.auth(superAdmin.id);
    tok.verification = await kit.auth((await fx.admin('VERIFICATION')).id);
    tok.support = await kit.auth((await fx.admin('SUPPORT')).id);
    tok.moderation = await kit.auth((await fx.admin('MODERATION')).id);
    tok.finance = await kit.auth((await fx.admin('FINANCE')).id);
    ne = await s.countries.createCountry(superAdmin.id, { isoCode: 'NE', name: 'Niger', currencyCode: 'XOF', timezone: 'Africa/Niamey' });
    countries.push(ne.id);
  });
  afterAll(async () => {
    try {
      await fx.cleanup();
      await s.prisma.trip.updateMany({ where: { corridorId: { in: corridorIds } }, data: { corridorId: null } });
      await s.prisma.corridor.deleteMany({ where: { id: { in: corridorIds } } });
      await s.prisma.city.deleteMany({ where: { id: { in: cityIds } } });
      await deleteTestCountries(s.prisma, countries);
      await resetPolicyVersions(s.prisma);
    } finally {
      await kit.app.close();
      await s.prisma.$disconnect();
    }
  });

  // ------------------------------------------------------------------ 1. GET /payments/:id

  describe('GET /payments/:id : règles figées et mode de réservation', () => {
    it('renvoie les versions figées de la réservation, pas celles en vigueur aujourd’hui', async () => {
      const { driver, pax, booking } = await k.paid({ price: 1500 });
      const frozen = await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { commissionVersion: true, cancellationVersion: true } });
      const payment = await k.payment(booking.id);
      await s.prisma.booking.update({ where: { id: booking.id }, data: { bookingModeSnapshot: 'AUTOMATIC' } });

      const publishedBefore = await s.settings.commissionVersion(BJ);
      await s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 7, chargedTo: 'DRIVER' }, { reason: 'Test des versions figées' });
      await s.settings.publishCancellation(BJ, { tiers: [{ minHours: 0, penaltyPct: 100 }] }, { reason: 'Test des versions figées' });
      expect((await s.settings.commissionVersion(BJ)).version).toBe(publishedBefore.version + 1);

      const expected = { commissionVersion: frozen.commissionVersion!.version, cancellationVersion: frozen.cancellationVersion!.version, bookingModeSnapshot: 'AUTOMATIC' };
      for (const who of [await kit.auth(pax.id), await kit.auth(driver.id), tok.finance]) {
        const res = await get(`/payments/${payment.id}`, who).expect(200);
        expect(res.body).toMatchObject(expected);
        expect(res.body.booking).toMatchObject(expected);
        // Non-régression : les champs historiques restent là.
        expect(res.body).toMatchObject({ id: payment.id, bookingId: booking.id, status: 'HELD', currencyCode: 'XOF' });
        expect(res.body.booking).toMatchObject({ id: booking.id, seats: 1, trip: expect.objectContaining({ originLabel: 'Cotonou' }) });
        expect(res.body).toHaveProperty('refunds');
        expect(res.body).toHaveProperty('payout');
        expect(res.body).not.toHaveProperty('idempotencyKey');
      }
      // Les nouvelles réservations, elles, prennent la nouvelle version.
      expect(frozen.commissionVersion!.version).toBe(publishedBefore.version);
    });

    it('bookingModeSnapshot vaut null pour une réservation d’avant le champ, et la confidentialité du conducteur est inchangée', async () => {
      const { driver, pax, booking } = await k.paid();
      await s.prisma.booking.update({ where: { id: booking.id }, data: { bookingModeSnapshot: null } });
      const payment = await k.payment(booking.id);
      const asDriver = (await get(`/payments/${payment.id}`, await kit.auth(driver.id)).expect(200)).body;
      expect(asDriver.bookingModeSnapshot).toBeNull();
      expect(asDriver).not.toHaveProperty('providerRef');
      expect(asDriver).not.toHaveProperty('payerPhoneMasked');
      const outsider = await fx.user();
      await get(`/payments/${payment.id}`, await kit.auth(outsider.id)).expect(404);
      await get(`/payments/${payment.id}`).expect(401);
      expect(pax.id).toBeTruthy();
    });
  });

  // ------------------------------------------------------------------ 2. /admin/trips

  describe('GET /admin/trips : mode, devise, distance, corridor', () => {
    it('liste : bookingMode, currencyCode, distanceM, corridorId et corridor { id, label } (null sans corridor)', async () => {
      const tag = Date.now() % 1e6;
      const [a, b] = await Promise.all([`Alpha${tag}`, `Beta${tag}`].map((name, i) => s.countries.createCity(superAdmin.id, BJ, { name, latitude: 6.3 + i, longitude: 2.4 + i })));
      cityIds.push(a.id, b.id);
      const corridor = await s.countries.createCorridor(superAdmin.id, BJ, { originCityId: a.id, destinationCityId: b.id });
      corridorIds.push(corridor.id);

      const driver = await fx.user({ driver: true });
      const withCorridor = await makeTrip(s, driver, { bookingMode: 'AUTOMATIC', hours: 5 });
      const without = await makeTrip(s, driver, { hours: 6 });
      await s.prisma.trip.update({ where: { id: withCorridor.id }, data: { corridorId: corridor.id, distanceM: 123_456 } });

      const list = (await get(`/admin/trips?driverId=${driver.id}&take=100`, tok.support).expect(200)).body;
      const byId = (id: string) => list.items.find((t: { id: string }) => t.id === id);
      expect(byId(withCorridor.id)).toMatchObject({
        bookingMode: 'AUTOMATIC', currencyCode: 'XOF', distanceM: 123_456, corridorId: corridor.id,
        corridor: { id: corridor.id, label: `Alpha${tag} → Beta${tag}` },
      });
      expect(byId(without.id)).toMatchObject({ bookingMode: 'MANUAL', currencyCode: 'XOF', corridorId: null, corridor: null });
      expect(byId(without.id).distanceM === null || typeof byId(without.id).distanceM === 'number').toBe(true);
      // Non-régression : champs historiques.
      expect(byId(withCorridor.id)).toMatchObject({
        id: withCorridor.id, originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', status: 'SCHEDULED', seatsTotal: 3, seatsAvailable: 3,
        driver: { userId: driver.id, user: { firstName: expect.any(String) } }, _count: { bookings: 0 }, });
      expect(byId(withCorridor.id)).toHaveProperty('paymentStatus');
      expect(list.total).toBe(2);
    });

    it('détail : corridor { id, label } en plus de corridorId, le reste est inchangé', async () => {
      const [t] = await s.prisma.trip.findMany({ where: { corridorId: { not: null }, driver: { userId: { in: fx.userIds } } }, take: 1 });
      const corridor = await s.prisma.corridor.findUniqueOrThrow({ where: { id: t.corridorId! }, include: { originCity: true, destinationCity: true } });
      const detail = (await get(`/admin/trips/${t.id}`, tok.support).expect(200)).body;
      expect(detail).toMatchObject({
        id: t.id, corridorId: corridor.id, corridor: { id: corridor.id, label: `${corridor.originCity.name} → ${corridor.destinationCity.name}` },
        bookingMode: 'AUTOMATIC', currencyCode: 'XOF', vehicle: expect.objectContaining({ plate: expect.any(String) }), bookings: [], coords: expect.anything(),
      });
      expect(detail).toHaveProperty('paymentStatus');

      const driver = await fx.user({ driver: true });
      const plain = await makeTrip(s, driver);
      const d2 = (await get(`/admin/trips/${plain.id}`, tok.support).expect(200)).body;
      expect(d2).toMatchObject({ corridorId: null, corridor: null });
    });
  });

  // ------------------------------------------------------------------ 3. effectiveFrom

  describe('effectiveFrom des règles financières en vigueur', () => {
    it('GET /cancellation-policy et GET /commissions/config renvoient la date d’effet de la version en vigueur', async () => {
      // Un pays créé reçoit la version 1 (copie des règles du pays par défaut).
      const c1 = await s.settings.commissionVersion(ne.id);
      const x1 = await s.settings.cancellationVersion(ne.id);
      expect(c1.version).toBe(1);
      expect((await get(`/commissions/config?countryId=${ne.id}`).expect(200)).body).toMatchObject({ version: 1, effectiveFrom: c1.effectiveFrom.toISOString() });
      expect((await get(`/cancellation-policy?countryId=${ne.id}`).expect(200)).body).toMatchObject({ version: 1, effectiveFrom: x1.effectiveFrom.toISOString(), tiers: x1.policy.tiers });

      // Une nouvelle version prenant effet maintenant devient la version en vigueur, avec sa propre date.
      const c2 = await s.settings.publishCommission(ne.id, { mode: 'PERCENT', value: 9, chargedTo: 'PASSENGER' }, { reason: 'Test' });
      const x2 = await s.settings.publishCancellation(ne.id, { tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 0, penaltyPct: 50 }] }, { reason: 'Test' });
      const commission = (await get(`/commissions/config?countryId=${ne.id}`).expect(200)).body;
      expect(commission).toMatchObject({ version: 2, effectiveFrom: c2.effectiveFrom.toISOString(), commission: { mode: 'PERCENT', value: 9, chargedTo: 'PASSENGER' }, paymentsEnabled: true });
      const cancellation = (await get(`/cancellation-policy?countryId=${ne.id}`).expect(200)).body;
      expect(cancellation).toMatchObject({ version: 2, effectiveFrom: x2.effectiveFrom.toISOString(), tiers: x2.tiers });

      // Une version programmée dans le futur n'est pas « en vigueur » : la date reste celle de la version courante.
      await s.settings.publishCommission(ne.id, { mode: 'PERCENT', value: 12, chargedTo: 'PASSENGER' }, { reason: 'Test', effectiveFrom: new Date(Date.now() + 10 * DAY) });
      const still = (await get(`/commissions/config?countryId=${ne.id}`).expect(200)).body;
      expect(still).toMatchObject({ version: 2, effectiveFrom: c2.effectiveFrom.toISOString() });
      // Par défaut (sans countryId) : le pays du Bénin.
      const bj = await s.settings.commissionVersion(BJ);
      expect((await get('/commissions/config').expect(200)).body).toMatchObject({ version: bj.version, effectiveFrom: bj.effectiveFrom.toISOString() });
    });
  });

  // ------------------------------------------------------------------ 4. /admin/drivers

  describe('GET /admin/drivers : suspension et filtre de statut du cahier', () => {
    const personalDoc = (driverId: string) => s.prisma.driverDocument.create({ data: { driverId, type: 'ID_CARD', storageKey: `t/${driverId}/id`, status: 'SUBMITTED' } });
    async function driverIn(state: Record<string, unknown>, withDoc = false) {
      const u = await fx.user();
      await s.prisma.driver.create({ data: { userId: u.id, ...state } });
      if (withDoc) await personalDoc(u.id);
      return u.id;
    }
    const ids: Record<string, string> = {};
    const list = async (q = '') => (await get(`/admin/drivers?take=100${q}`, tok.verification).expect(200)).body as { userId: string; status: string; suspendedAt: string | null; suspensionReason: string | null; suspended: boolean; verificationStatus: string }[];

    beforeAll(async () => {
      ids.DRAFT = await driverIn({ verificationStatus: 'SUBMITTED' });
      ids.PENDING_SUBMITTED = await driverIn({ verificationStatus: 'SUBMITTED' }, true);
      ids.PENDING_UNDER = await driverIn({ verificationStatus: 'UNDER_REVIEW' });
      ids.PENDING_COMPLETE = await driverIn({ verificationStatus: 'TO_COMPLETE' });
      ids.APPROVED = (await fx.user({ driver: true })).id;
      ids.REJECTED = await driverIn({ verificationStatus: 'REJECTED' });
      ids.REJECTED_SUSPENDED = await driverIn({ verificationStatus: 'REJECTED', suspended: true, suspendedFor: 'ADMIN' });
      ids.SUSPENDED_ADMIN = (await fx.user({ driver: true })).id;
      await adminDrivers.setSuspended(superAdmin.id, ids.SUSPENDED_ADMIN, true, 'Plaintes répétées');
      ids.SUSPENDED_NULL = await driverIn({ verificationStatus: 'VERIFIED', suspended: true });
      ids.EXPIRED = await driverIn({ verificationStatus: 'VERIFIED', suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' });
    });

    it('chaque conducteur expose suspendedAt et suspensionReason (null s’il n’est pas suspendu)', async () => {
      const rows = await list();
      const by = (id: string) => rows.find((r) => r.userId === id)!;
      expect(by(ids.SUSPENDED_ADMIN)).toMatchObject({ suspended: true, suspensionReason: 'Plaintes répétées', suspendedAt: expect.any(String) });
      expect(Date.now() - new Date(by(ids.SUSPENDED_ADMIN).suspendedAt!).getTime()).toBeLessThan(60_000);
      expect(by(ids.APPROVED)).toMatchObject({ suspended: false, suspendedAt: null, suspensionReason: null });
      // Non-régression : forme historique.
      expect(by(ids.APPROVED)).toMatchObject({ userId: ids.APPROVED, verificationStatus: 'VERIFIED', suspendedFor: null, status: 'APPROVED', complementsRequested: false, user: expect.objectContaining({ firstName: expect.any(String) }) });
      await adminDrivers.setSuspended(superAdmin.id, ids.SUSPENDED_ADMIN, false);
      expect(by((await list()).find((r) => r.userId === ids.SUSPENDED_ADMIN)!.userId)).toBeTruthy();
      expect((await list()).find((r) => r.userId === ids.SUSPENDED_ADMIN)).toMatchObject({ suspendedAt: null, suspensionReason: null });
      await adminDrivers.setSuspended(superAdmin.id, ids.SUSPENDED_ADMIN, true, 'Plaintes répétées');
    });

    it('le filtre status accepte les six statuts du cahier et donne exactement ce que calcule driverStatusOf', async () => {
      const all = await list();
      expect(new Set(all.map((r) => r.status))).toEqual(new Set(DRIVER_STATUSES)); // tous les statuts sont représentés dans le jeu d'essai
      const mine = new Set(Object.values(ids));
      for (const status of DRIVER_STATUSES) {
        const rows = await list(`&status=${status}`);
        expect(rows.every((r) => r.status === status)).toBe(true);
        expect(rows.filter((r) => mine.has(r.userId)).map((r) => r.userId).sort()).toEqual(all.filter((r) => mine.has(r.userId) && r.status === status).map((r) => r.userId).sort());
      }
      const of = (status: string) => list(`&status=${status}`).then((rows) => rows.map((r) => r.userId));
      expect(await of('DRAFT')).toContain(ids.DRAFT);
      expect(await of('DRAFT')).not.toContain(ids.PENDING_SUBMITTED);
      expect(await of('PENDING_REVIEW')).toEqual(expect.arrayContaining([ids.PENDING_SUBMITTED, ids.PENDING_UNDER, ids.PENDING_COMPLETE]));
      expect(await of('REJECTED')).toContain(ids.REJECTED);
      expect(await of('REJECTED')).not.toContain(ids.REJECTED_SUSPENDED); // un dossier refusé puis suspendu est « suspendu »
      expect(await of('SUSPENDED')).toEqual(expect.arrayContaining([ids.SUSPENDED_ADMIN, ids.SUSPENDED_NULL, ids.REJECTED_SUSPENDED]));
      expect(await of('EXPIRED')).toContain(ids.EXPIRED);
      expect(await of('EXPIRED')).not.toContain(ids.SUSPENDED_ADMIN);
      expect(await of('APPROVED')).toContain(ids.APPROVED);
      // Même fonction pure que le calcul de l'affichage.
      expect(driverStatusOf({ verificationStatus: 'REJECTED', suspended: true, suspendedFor: 'ADMIN', personalDocumentCount: 0 }).status).toBe('SUSPENDED');
    });

    it('les filtres existants (statuts de vérification stockés) et la pagination marchent toujours ; un statut inconnu est refusé', async () => {
      for (const status of ['SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'TO_COMPLETE']) {
        const rows = await list(`&status=${status}`);
        expect(rows.length).toBeGreaterThan(0);
        expect(rows.every((r) => r.verificationStatus === status)).toBe(true);
      }
      const page = (await get('/admin/drivers?status=VERIFIED&take=1', tok.verification).expect(200)).body;
      expect(page).toHaveLength(1);
      await get('/admin/drivers?status=INCONNU', tok.verification).expect(400);
      await get('/admin/drivers?status=draft', tok.verification).expect(400);
      await get('/admin/drivers', tok.support).expect(403);
    });
  });

  // ------------------------------------------------------------------ 5. aperçu de blocage

  describe('POST /admin/countries/:id/document-requirements/preview', () => {
    const url = () => `/admin/countries/${ne.id}/document-requirements/preview`;
    const current = { driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] };
    const ids: Record<string, string> = {};
    const future = new Date(Date.now() + 365 * DAY);

    async function inNiger(u: { id: string }) {
      await s.prisma.user.update({ where: { id: u.id }, data: { countryId: ne.id } });
      return u.id;
    }
    const inspection = (driverId: string, vehicleId: string) =>
      s.prisma.driverDocument.create({ data: { driverId, vehicleId, type: 'TECHNICAL_INSPECTION', storageKey: `t/${driverId}/${vehicleId}/ct`, status: 'VERIFIED', expiresAt: future } });

    beforeAll(async () => {
      // A et B : un véhicule en règle ; A a aussi un contrôle technique vérifié.
      const a = await fx.user({ driver: true });
      const b = await fx.user({ driver: true });
      // C : deux véhicules en règle, un seul avec contrôle technique → un véhicule bloqué, mais pas le conducteur.
      const c = await fx.user({ driver: true });
      const c2 = await s.prisma.vehicle.create({ data: { driverId: c.id, plate: `NE${Date.now() % 1e7}`, brand: 'Kia', model: 'Rio', color: 'Gris', seats: 4 } });
      await fx.vehicleDocuments(c.id, c2.id);
      // D : déjà non publiable (véhicule sans pièces) ; E : suspendu ; F : dossier non vérifié : aucun des trois n'est compté.
      const d = await fx.user({ driver: true, vehicleDocuments: false });
      const e = await fx.user({ driver: true });
      await s.prisma.driver.update({ where: { userId: e.id }, data: { suspended: true, suspendedFor: 'ADMIN' } });
      const f = await fx.user({ driver: true });
      await s.prisma.driver.update({ where: { userId: f.id }, data: { verificationStatus: 'UNDER_REVIEW' } });
      // G : conducteur du Bénin, même profil que B : ne doit jamais être compté pour le Niger.
      const g = await fx.user({ driver: true });
      for (const [name, u] of Object.entries({ a, b, c, d, e, f })) ids[name] = await inNiger(u);
      ids.g = g.id;
      await inspection(a.id, a.vehicleId);
      await inspection(c.id, c.vehicleId);
    });

    const preview = async (body: unknown, token = tok.super) => (await post(url(), token, body).expect(200)).body as { blockedDrivers: number; blockedVehicles: number };
    const snapshot = async () => ({
      settings: await s.prisma.countrySetting.count(),
      global: await s.prisma.setting.count(),
      audit: await s.prisma.auditLog.count(),
      docs: await s.prisma.driverDocument.count(),
      requirements: await s.settings.documentRequirements(ne.id),
    });

    it('politique identique ou plus souple : personne n’est bloqué', async () => {
      expect(await preview(current)).toEqual({ blockedDrivers: 0, blockedVehicles: 0 });
      expect(await preview({ driver: ['ID_CARD'], vehicle: [], expiryRequired: [] })).toEqual({ blockedDrivers: 0, blockedVehicles: 0 });
    });

    it('exiger un contrôle technique bloque les véhicules et les conducteurs sans véhicule en règle', async () => {
      // B (un véhicule sans contrôle) devient non publiable ; A non ; C garde un véhicule en règle mais l'autre est bloqué.
      expect(await preview({ ...current, vehicle: [...current.vehicle, 'TECHNICAL_INSPECTION'] })).toEqual({ blockedDrivers: 1, blockedVehicles: 2 });
    });

    it('exiger une pièce personnelle de plus bloque tous les conducteurs approuvés du pays, et eux seuls', async () => {
      // A, B et C (approuvés, non suspendus, publiables). Ni D (déjà bloqué), ni E (suspendu), ni F (non vérifié), ni G (autre pays).
      const r = await preview({ ...current, driver: [...current.driver, 'PASSPORT'] });
      expect(r.blockedDrivers).toBe(3);
      expect(r.blockedVehicles).toBe(0); // les pièces de véhicule n'ont pas changé
    });

    it('exiger la date d’expiration de la carte grise bloque les véhicules dont la carte grise n’en a pas', async () => {
      // Le jeu d'essai crée les cartes grises sans échéance : 4 véhicules en règle (A, B, C×2) deviennent « sans date ».
      const r = await preview({ ...current, expiryRequired: ['INSURANCE', 'VEHICLE_REGISTRATION'] });
      expect(r).toEqual({ blockedDrivers: 3, blockedVehicles: 4 });
    });

    it('correspond exactement à ce que la publication refuserait ensuite (contrôle par la règle réelle)', async () => {
      const proposal = { ...current, vehicle: [...current.vehicle, 'TECHNICAL_INSPECTION'] };
      const canPublish = async (id: string) => s.trips.assertCanPublish(id).then(() => true, () => false);
      const before = new Map<string, boolean>();
      for (const [name, id] of Object.entries(ids)) before.set(name, await canPublish(id));
      expect([...before].filter(([, ok]) => ok).map(([n]) => n).sort()).toEqual(['a', 'b', 'c', 'g']);

      const predicted = await preview(proposal);
      await Promise.all([s.settings, appSettings].map((x) => x.set('drivers.documents', { version: 2, ...proposal }, ne.id)));
      try {
        let blocked = 0;
        for (const [name, id] of Object.entries(ids)) if (name !== 'g' && before.get(name) && !(await canPublish(id))) blocked++;
        expect(blocked).toBe(predicted.blockedDrivers);
        expect(await canPublish(ids.g)).toBe(true); // le Bénin n'est pas concerné
        // Une fois la politique appliquée, la même proposition ne bloque plus personne de plus.
        expect(await preview(proposal)).toEqual({ blockedDrivers: 0, blockedVehicles: 0 });
      } finally {
        await Promise.all([s.settings, appSettings].map((x) => x.clearForCountry('drivers.documents', ne.id)));
      }
    });

    it('n’écrit rien : ni réglage, ni pièce, ni journal d’audit', async () => {
      const before = await snapshot();
      await preview({ ...current, driver: [...current.driver, 'PASSPORT'], vehicle: [...current.vehicle, 'TECHNICAL_INSPECTION'] });
      expect(await snapshot()).toEqual(before);
    });

    it('SUPER_ADMIN seulement ; corps validé comme le réglage ; pays inconnu → 404', async () => {
      for (const t of [tok.support, tok.verification, tok.moderation, tok.finance]) await post(url(), t, current).expect(403);
      await kit.api().post(`/api/v1${url()}`).send(current).expect(401);
      await post(url(), tok.super, {}).expect(400);
      await post(url(), tok.super, { ...current, driver: [] }).expect(400); // au moins une pièce personnelle
      await post(url(), tok.super, { ...current, driver: ['INSURANCE'] }).expect(400); // type non admis pour un conducteur
      await post(url(), tok.super, { ...current, vehicle: ['ID_CARD'] }).expect(400);
      await post(url(), tok.super, { ...current, driver: ['ID_CARD', 'ID_CARD'] }).expect(400);
      await post(url(), tok.super, { ...current, expiryRequired: ['N_IMPORTE_QUOI'] }).expect(400);
      await post('/admin/countries/00000000-0000-4000-8000-0000000000ff/document-requirements/preview', tok.super, current).expect(404);
      await post('/admin/countries/pas-un-uuid/document-requirements/preview', tok.super, current).expect(400);
    });
  });

  // ------------------------------------------------------------------ 6. réglages effectifs

  describe('GET /admin/countries/:id/settings : valeur par défaut et origine', () => {
    const keys = ['fare.cap', 'corridors.required', 'corridors.radiusKm', 'limits.tripsPer24h', 'booking.responseHours', 'drivers.documents'];
    const effective = async () => (await get(`/admin/countries/${ne.id}/settings/effective`, tok.support).expect(200)).body;

    it('chaque clé connue porte value, default et origin ; la forme de la liste n’a pas changé', async () => {
      const body = await effective();
      expect(body.countryId).toBe(ne.id);
      expect(Object.keys(body.effective).sort()).toEqual([...keys].sort());
      for (const key of keys) expect(Object.keys(body.effective[key]).sort()).toEqual(['default', 'origin', 'value']);
      expect(body.effective).toMatchObject({
        'fare.cap': { default: { enabled: false, perKmXof: null, marginPct: 0 }, origin: 'default' },
        'corridors.required': { default: false, value: false, origin: 'default' },
        'corridors.radiusKm': { default: 15, value: 15, origin: 'default' },
        'limits.tripsPer24h': { default: 6, value: 6, origin: 'default' },
        'booking.responseHours': { default: 12, value: 12, origin: 'default' },
        'drivers.documents': { default: { version: 1, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] }, origin: 'default' },
      });
      // La liste historique (réglages propres au pays) est inchangée : vide ici.
      expect((await get(`/admin/countries/${ne.id}/settings`, tok.support).expect(200)).body).toEqual([]);
    });

    it('l’origine suit pays > global > défaut, et la valeur effective suit l’origine', async () => {
      await Promise.all([s.settings, appSettings].map((x) => x.set('limits.tripsPer24h', 9))); // global
      await Promise.all([s.settings, appSettings].map((x) => x.set('limits.tripsPer24h', 3, ne.id))); // pays
      await Promise.all([s.settings, appSettings].map((x) => x.set('booking.responseHours', 24))); // global seul
      try {
        let e = (await effective()).effective;
        expect(e['limits.tripsPer24h']).toEqual({ value: 3, default: 6, origin: 'country' });
        expect(e['booking.responseHours']).toEqual({ value: 24, default: 12, origin: 'global' });
        expect(e['corridors.radiusKm'].origin).toBe('default');
        await Promise.all([s.settings, appSettings].map((x) => x.clearForCountry('limits.tripsPer24h', ne.id)));
        e = (await effective()).effective;
        expect(e['limits.tripsPer24h']).toEqual({ value: 9, default: 6, origin: 'global' });
        // Le réglage propre au pays garde la forme historique, avec l'origine et le défaut en plus.
        await Promise.all([s.settings, appSettings].map((x) => x.set('corridors.radiusKm', 30, ne.id)));
        const rows = (await get(`/admin/countries/${ne.id}/settings`, tok.support).expect(200)).body;
        expect(rows).toEqual([{ key: 'corridors.radiusKm', value: 30, updatedAt: expect.any(String), origin: 'country', default: 15 }]);
        expect((await effective()).effective['corridors.radiusKm']).toEqual({ value: 30, default: 15, origin: 'country' });
      } finally {
        await s.prisma.setting.deleteMany({ where: { key: { in: ['limits.tripsPer24h', 'booking.responseHours'] } } });
        await s.prisma.countrySetting.deleteMany({ where: { countryId: ne.id } });
        await s.settings.clearForCountry('limits.tripsPer24h', ne.id);
      }
      // Le global retiré : retour au défaut (le cache du service HTTP est vidé par le temps ; on relit en base directement).
      expect(await s.settings.originOf('limits.tripsPer24h', ne.id)).toBe('default');
    });

    it('lecture ouverte à tout administrateur, refusée au public, 404 pour un pays inconnu', async () => {
      for (const t of [tok.support, tok.verification, tok.moderation, tok.finance, tok.super]) await get(`/admin/countries/${ne.id}/settings/effective`, t).expect(200);
      await get(`/admin/countries/${ne.id}/settings/effective`).expect(401);
      await get('/admin/countries/00000000-0000-4000-8000-0000000000ff/settings/effective', tok.super).expect(404);
    });
  });
});
