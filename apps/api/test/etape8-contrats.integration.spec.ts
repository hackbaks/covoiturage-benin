/**
 * Étape 8 : contrats d'API M1 à M7 (docs/ETAPE8_CONTRATS_API.md) — vraie base PostgreSQL/PostGIS, vraie application HTTP.
 * Chaque ajout est vérifié, et les anciennes réponses (champs historiques) restent contrôlées.
 */
import { AdminDriversService } from '../src/admin/admin-drivers.service';
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { DocumentExpiryService } from '../src/drivers/document-expiry.service';
import { SettingsService } from '../src/settings/settings.service';
import { COTONOU, PORTO_NOVO, deleteTestCountries, resetPolicyVersions } from './helpers';
import { bootApp } from './http-kit';
import { paymentKit } from './payments.helpers';
import { Fixture, buildTripServices, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const DAY = 86_400_000;
const BJ = DEFAULT_COUNTRY_ID;

run('Étape 8 : contrats d’API (M1 à M7)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const adminDrivers = new AdminDriversService(s.prisma, s.storage, s.audit, s.settings, s.trips);
  const expiry = new DocumentExpiryService(s.prisma, { get: () => 30 } as never, s.settings, s.trips);
  let kit: Awaited<ReturnType<typeof bootApp>>;
  let appSettings: SettingsService;
  let superAdmin: { id: string };
  const tok: Record<'super' | 'verification' | 'support' | 'moderation' | 'finance', string> = {} as never;
  const countries: string[] = [];
  let ml: { id: string };

  const get = (path: string, auth?: string) => (auth ? kit.api().get(`/api/v1${path}`).set('Authorization', auth) : kit.api().get(`/api/v1${path}`));
  const who = async (u: { id: string }) => kit.auth(u.id);
  const trip = (id: string) => s.prisma.trip.findUniqueOrThrow({ where: { id } });
  const booking = (id: string) => s.prisma.booking.findUniqueOrThrow({ where: { id } });

  async function openCountry(isoCode: string, name: string, currencyCode: string, timezone: string) {
    const c = await s.countries.createCountry(superAdmin.id, { isoCode, name, currencyCode, timezone });
    await s.countries.setCountryStatus(superAdmin.id, c.id, 'ACTIVE', 'Ouverture du test');
    countries.push(c.id);
    return c;
  }

  /** Conducteur avec trois passagers : accepté et payé, en attente de décision et payé, en attente de paiement (prix 1000). */
  async function scenario(opts: { hours?: number } = {}) {
    const driver = await fx.user({ driver: true });
    const [accepted, pending, unpaid] = [await fx.user(), await fx.user(), await fx.user()];
    const t = await makeTrip(s, driver, { fare: 1000, seats: 3, hours: opts.hours ?? 4 });
    const a = await s.bookings.create(accepted.id, { tripId: t.id });
    await k.pay(accepted, a.id);
    await s.bookings.accept(driver.id, a.id);
    const p = await s.bookings.create(pending.id, { tripId: t.id });
    await k.pay(pending, p.id);
    const u = await s.bookings.create(unpaid.id, { tripId: t.id });
    return { driver, trip: t, accepted, pending, unpaid, a, p, u };
  }

  jest.setTimeout(240_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    kit = await bootApp(s);
    appSettings = kit.app.get(SettingsService);
    superAdmin = await fx.admin('SUPER_ADMIN');
    tok.super = await who(superAdmin);
    tok.verification = await who(await fx.admin('VERIFICATION'));
    tok.support = await who(await fx.admin('SUPPORT'));
    tok.moderation = await who(await fx.admin('MODERATION'));
    tok.finance = await who(await fx.admin('FINANCE'));
    ml = await openCountry('ML', 'Mali', 'XAF', 'Africa/Bamako');
  });
  afterAll(async () => {
    try {
      await fx.cleanup();
      await deleteTestCountries(s.prisma, countries);
      await resetPolicyVersions(s.prisma);
    } finally {
      await kit.app.close();
      await s.prisma.$disconnect();
    }
  });

  // ================================================================== M1
  describe('M1 : profil, pays et mode de réservation par défaut', () => {
    it('GET /me ajoute countryId, country et autoAccept (faux par défaut) sans retirer les champs existants', async () => {
      const u = await fx.user();
      const res = await get('/me', await who(u)).expect(200);
      expect(res.body).toMatchObject({
        id: u.id, firstName: expect.stringMatching(/^U\d+$/), identityStatus: 'NONE', identityVerified: false, ratingCount: 0,
        countryId: BJ,
        country: { id: BJ, isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF' },
        autoAccept: false,
      });
      for (const old of ['phone', 'lastName', 'district', 'photoKey', 'consentAt', 'createdAt', 'identityVerifiedAt', 'rating', 'legal']) expect(res.body).toHaveProperty(old);
      expect(res.body).not.toHaveProperty('preferences');
      expect(Object.keys(res.body.country).sort()).toEqual(['currencyCode', 'id', 'isoCode', 'name']);
    });

    it('PATCH /me règle autoAccept (créant la préférence au besoin) sans toucher au reste', async () => {
      const u = await fx.user();
      await s.prisma.userPreference.delete({ where: { userId: u.id } }); // un compte sans ligne de préférences
      const auth = await who(u);
      const on = await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ autoAccept: true }).expect(200);
      expect(on.body).toMatchObject({ autoAccept: true, firstName: expect.stringMatching(/^U\d+$/), countryId: BJ });
      expect((await get('/me', auth)).body.autoAccept).toBe(true);
      // Une mise à jour du profil sans autoAccept ne le réinitialise pas.
      await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ district: 'Akpakpa' }).expect(200);
      const me = (await get('/me', auth)).body;
      expect(me).toMatchObject({ autoAccept: true, district: 'Akpakpa' });
      await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ autoAccept: false }).expect(200);
      expect((await get('/me', auth)).body.autoAccept).toBe(false);
      await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ autoAccept: 'oui' }).expect(400);
    });

    it('autoAccept devient le mode des nouveaux trajets du conducteur', async () => {
      const driver = await fx.user({ driver: true });
      await kit.api().patch('/api/v1/me').set('Authorization', await who(driver)).send({ autoAccept: true }).expect(200);
      expect((await makeTrip(s, driver, { fare: 0 })).bookingMode).toBe('AUTOMATIC');
    });

    it('PATCH /me accepte un pays ouvert, refuse (400) un pays fermé, inconnu ou mal formé, et les champs inconnus', async () => {
      const u = await fx.user();
      const auth = await who(u);
      const closed = await s.countries.createCountry(superAdmin.id, { isoCode: 'SN', name: 'Sénégal', currencyCode: 'XOF', timezone: 'Africa/Dakar' });
      countries.push(closed.id);
      const refused = await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ countryId: closed.id }).expect(400);
      expect(refused.body.message).toMatch(/pas ouvert/);
      await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ countryId: '00000000-0000-4000-8000-000000000999' }).expect(400);
      await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ countryId: 'bénin' }).expect(400);
      await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ role: 'ADMIN' }).expect(400);
      expect((await get('/me', auth)).body.countryId).toBe(BJ); // rien n'a changé

      const ok = await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ countryId: ml.id }).expect(200);
      expect(ok.body).toMatchObject({ countryId: ml.id, country: { isoCode: 'ML', currencyCode: 'XAF' } });
    });

    it('le changement de pays n’est pas rétroactif : trajets et réservations gardent leur pays et leur devise', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const t = await makeTrip(s, driver, { fare: 0 });
      const b = await s.bookings.create(pax.id, { tripId: t.id });
      for (const u of [driver, pax]) await kit.api().patch('/api/v1/me').set('Authorization', await who(u)).send({ countryId: ml.id }).expect(200);
      expect(await trip(t.id)).toMatchObject({ countryId: BJ, currencyCode: 'XOF' });
      const res = await get(`/reservations/${b.id}`, await who(pax)).expect(200);
      expect(res.body.status).toBe(b.status);
      expect((await get('/me', await who(pax))).body.country.currencyCode).toBe('XAF');
    });
  });

  // ================================================================== M2 / M3
  describe('M2 : politique de prix du pays', () => {
    it('fare-policy garde ses champs et ajoute corridorsRequired et currencyCode', async () => {
      const bj = await get(`/countries/${BJ}/fare-policy`).expect(200);
      expect(bj.body).toEqual({ enabled: false, perKmXof: null, marginPct: 0, corridorsRequired: false, currencyCode: 'XOF' });
      await appSettings.set('corridors.required', true, ml.id);
      await appSettings.set('fare.cap', { enabled: true, perKmXof: 120, marginPct: 10 }, ml.id);
      const m = await get(`/countries/${ml.id}/fare-policy`).expect(200);
      expect(m.body).toEqual({ enabled: true, perKmXof: 120, marginPct: 10, corridorsRequired: true, currencyCode: 'XAF' });
      await appSettings.clearForCountry('corridors.required', ml.id);
      await appSettings.clearForCountry('fare.cap', ml.id);
    });

    it('404 pour un pays inconnu, 400 pour un identifiant mal formé', async () => {
      await get('/countries/00000000-0000-4000-8000-000000000999/fare-policy').expect(404);
      await get('/countries/xyz/fare-policy').expect(400);
    });

    it('GET /countries expose currencyCode et timezone de chaque pays ouvert', async () => {
      const res = await get('/countries').expect(200);
      expect(res.body.find((c: { isoCode: string }) => c.isoCode === 'BJ')).toEqual({ id: BJ, isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo' });
      expect(res.body.find((c: { isoCode: string }) => c.isoCode === 'ML')).toMatchObject({ currencyCode: 'XAF', timezone: 'Africa/Bamako' });
    });
  });

  describe('M3 : pièces exigées avant candidature', () => {
    const DEFAULTS = { version: 1, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] };

    it('GET /countries/:id/document-requirements est public et renvoie exactement quatre champs', async () => {
      const res = await get(`/countries/${BJ}/document-requirements`).expect(200);
      expect(res.body).toEqual(DEFAULTS);
      await get('/countries/00000000-0000-4000-8000-000000000999/document-requirements').expect(404);
      await get('/countries/xyz/document-requirements').expect(400);
    });

    it('le réglage drivers.documents du pays l’emporte, le reste retombe sur les valeurs par défaut', async () => {
      await appSettings.set('drivers.documents', { version: 4, driver: ['PASSPORT'], secret: 'jamais publié' }, ml.id);
      const res = await get(`/countries/${ml.id}/document-requirements`).expect(200);
      expect(res.body).toEqual({ version: 4, driver: ['PASSPORT'], vehicle: DEFAULTS.vehicle, expiryRequired: DEFAULTS.expiryRequired });
      // Le Bénin n'est pas touché.
      expect((await get(`/countries/${BJ}/document-requirements`)).body).toEqual(DEFAULTS);
    });

    it('GET /drivers/requirements suit le pays de l’utilisateur et exige une connexion', async () => {
      await get('/drivers/requirements').expect(401);
      const u = await fx.user();
      const auth = await who(u);
      expect((await get('/drivers/requirements', auth).expect(200)).body).toEqual(DEFAULTS);
      await kit.api().patch('/api/v1/me').set('Authorization', auth).send({ countryId: ml.id }).expect(200);
      const res = await get('/drivers/requirements', auth).expect(200);
      expect(res.body).toMatchObject({ version: 4, driver: ['PASSPORT'] });
      expect(Object.keys(res.body).sort()).toEqual(['driver', 'expiryRequired', 'vehicle', 'version']);
      await appSettings.clearForCountry('drivers.documents', ml.id);
    });
  });

  // ================================================================== M4
  describe('M4 : règles d’annulation figées d’une réservation', () => {
    afterEach(() => resetPolicyVersions(s.prisma));

    it('lit la version FIGÉE de la réservation, jamais celle en vigueur, et garde les anciens champs', async () => {
      const ctx = await k.accepted({ price: 2000, hours: 48 });
      const pax = await who(ctx.pax);
      const before = (await get(`/reservations/${ctx.booking.id}`, pax).expect(200)).body;
      expect(before.cancellationPolicy).toEqual({
        version: 1,
        tiers: [
          { minHours: 24, maxHours: null, refundPercent: 100 },
          { minHours: 2, maxHours: 24, refundPercent: 90 },
          { minHours: 0, maxHours: 2, refundPercent: 50 },
        ],
        hoursBeforeDeparture: expect.any(Number),
        refundIfCancelledNowXof: 2000,
      });
      expect(before.cancellationPolicy.hoursBeforeDeparture).toBeCloseTo(48, 1);
      expect(before.commissionVersion).toBe(1);
      // Non-régression : l'ancienne réponse n'a perdu aucun champ.
      expect(before).toMatchObject({
        id: ctx.booking.id, status: 'ACCEPTED', seats: 1, phase: 'UPCOMING', paymentStatus: 'HELD',
        trip: { id: ctx.trip.id, status: 'SCHEDULED' }, driver: { id: ctx.driver.id }, payment: { status: 'HELD', totalXof: 2000, paidXof: 2000 },
        reviewGiven: null, reviewReceived: null, cancelCause: null,
      });

      // Nouvelles règles publiées APRÈS la réservation : la réservation garde les siennes.
      await s.settings.publishCancellation(BJ, { tiers: [{ minHours: 24, penaltyPct: 50 }, { minHours: 0, penaltyPct: 100 }] }, { reason: 'Test' });
      await s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 20, chargedTo: 'DRIVER' }, { reason: 'Test' });
      const after = (await get(`/reservations/${ctx.booking.id}`, pax).expect(200)).body;
      expect(after.cancellationPolicy).toMatchObject({ version: 1, refundIfCancelledNowXof: 2000 });
      expect(after.cancellationPolicy.tiers).toHaveLength(3);
      expect(after.commissionVersion).toBe(1);

      // Une réservation créée maintenant prend les nouvelles règles.
      const fresh = await k.accepted({ price: 2000, hours: 48 });
      const detail = (await get(`/reservations/${fresh.booking.id}`, await who(fresh.pax)).expect(200)).body;
      expect(detail.cancellationPolicy).toMatchObject({ version: 2, refundIfCancelledNowXof: 1000 });
      expect(detail.cancellationPolicy.tiers).toEqual([
        { minHours: 24, maxHours: null, refundPercent: 50 },
        { minHours: 0, maxHours: 24, refundPercent: 0 },
      ]);
      expect(detail.commissionVersion).toBe(2);
    });

    it('« si j’annule maintenant » annonce exactement ce que l’annulation réelle rembourse (acceptée à 48 h, 10 h, 1 h)', async () => {
      for (const h of [48, 10, 1]) {
        const ctx = await k.accepted({ price: 2000, hours: h });
        const preview = (await get(`/reservations/${ctx.booking.id}`, await who(ctx.pax))).body.cancellationPolicy.refundIfCancelledNowXof;
        const real = await kit.api().post(`/api/v1/reservations/${ctx.booking.id}/cancel`).set('Authorization', await who(ctx.pax)).expect(200);
        expect(real.body.refund.refundXof).toBe(preview);
        expect(preview).toBe(h === 48 ? 2000 : h === 10 ? 1800 : 1000);
        // Après annulation, plus rien à prévoir.
        const done = (await get(`/reservations/${ctx.booking.id}`, await who(ctx.pax))).body;
        expect(done.cancellationPolicy.refundIfCancelledNowXof).toBeNull();
        expect(done).toMatchObject({ status: 'CANCELLED', cancelCause: null });
      }
    });

    it('une demande payée mais pas encore acceptée est remboursée en totalité, comme l’annulation réelle', async () => {
      const ctx = await k.paid({ price: 2000, hours: 1 });
      const pax = await who(ctx.pax);
      const preview = (await get(`/reservations/${ctx.booking.id}`, pax)).body.cancellationPolicy.refundIfCancelledNowXof;
      expect(preview).toBe(2000);
      const real = await kit.api().post(`/api/v1/reservations/${ctx.booking.id}/cancel`).set('Authorization', pax).expect(200);
      expect(real.body.refund.refundXof).toBe(2000);
    });

    it('null sans paiement retenu (trajet gratuit, paiement non fait), pour le conducteur et après le départ', async () => {
      const driver = await fx.user({ driver: true });
      const free = await makeTrip(s, driver, { fare: 0 });
      const pax = await fx.user();
      const fb = await s.bookings.create(pax.id, { tripId: free.id });
      expect((await get(`/reservations/${fb.id}`, await who(pax))).body.cancellationPolicy).toMatchObject({ version: 1, refundIfCancelledNowXof: null });

      const unpaid = await makeTrip(s, driver, { fare: 1000, hours: 5 });
      const ub = await s.bookings.create(pax.id, { tripId: unpaid.id });
      expect(ub.status).toBe('AWAITING_PAYMENT');
      expect((await get(`/reservations/${ub.id}`, await who(pax))).body.cancellationPolicy.refundIfCancelledNowXof).toBeNull();

      // Le conducteur voit les paliers mais pas le montant que toucherait le passager.
      const ctx = await k.accepted({ price: 2000, hours: 30 });
      const asDriver = await get(`/reservations/${ctx.booking.id}`, await who(ctx.driver)).expect(200);
      expect(asDriver.body.cancellationPolicy.tiers).toHaveLength(3);
      expect(asDriver.body.cancellationPolicy.refundIfCancelledNowXof).toBeNull();
      expect(asDriver.body.commissionVersion).toBe(1);
      // Trajet démarré : l'annulation n'est plus possible, donc aucun aperçu.
      await s.bookings.startTrip(ctx.driver.id, ctx.trip.id, k.minutes(ctx.trip.departureAt, -10));
      expect((await get(`/reservations/${ctx.booking.id}`, await who(ctx.pax))).body.cancellationPolicy.refundIfCancelledNowXof).toBeNull();
    });

    it('une réservation d’avant le versionnement (sans version figée) reçoit celle qui était en vigueur à sa création', async () => {
      const ctx = await k.accepted({ price: 2000, hours: 48 });
      await s.prisma.booking.update({ where: { id: ctx.booking.id }, data: { cancellationVersionId: null, commissionVersionId: null } });
      await s.settings.publishCancellation(BJ, { tiers: [{ minHours: 0, penaltyPct: 100 }] }, { reason: 'Test' });
      const res = (await get(`/reservations/${ctx.booking.id}`, await who(ctx.pax))).body;
      expect(res.cancellationPolicy).toMatchObject({ version: 1, refundIfCancelledNowXof: 2000 });
      expect(res.commissionVersion).toBe(1);
    });

    it('un tiers ne peut pas consulter la réservation (404)', async () => {
      const ctx = await k.paid({ price: 1000 });
      await get(`/reservations/${ctx.booking.id}`, await who(await fx.user())).expect(404);
    });
  });

  // ================================================================== M5
  describe('M5 : cause d’annulation, suspension et remboursements', () => {
    it('le conducteur annule son trajet : cause DRIVER sur le trajet, les réservations et la notification', async () => {
      const x = await scenario();
      const res = await kit.api().post(`/api/v1/trips/${x.trip.id}/cancel`).set('Authorization', await who(x.driver)).expect(200);
      // Anciens champs conservés, nouveaux champs ajoutés.
      expect(res.body).toMatchObject({ cancelled: true, notified: 3, searching: 1, refundedPassengers: 1, refundedXof: 1000 });
      const t = await trip(x.trip.id);
      expect(t).toMatchObject({ status: 'CANCELLED', cancelReason: 'DRIVER' });
      expect(t.cancelledAt).toBeInstanceOf(Date);
      for (const b of [x.a, x.p, x.u]) expect(await booking(b.id)).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DRIVER', cancelCause: 'DRIVER' });
      for (const pax of [x.accepted, x.pending, x.unpaid]) {
        const notes = await s.prisma.notification.findMany({ where: { userId: pax.id, type: 'TRIP_CANCELLED' } });
        expect(notes.length).toBeGreaterThan(0);
        for (const n of notes) expect(n.payload).toMatchObject({ tripId: x.trip.id, cause: 'DRIVER' });
      }
      const detail = (await get(`/reservations/${x.a.id}`, await who(x.accepted))).body;
      expect(detail).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DRIVER', cancelCause: 'DRIVER' });
      expect(detail.cancellationPolicy.refundIfCancelledNowXof).toBeNull();
    });

    it('annulation par le passager : pas de cause ; par le conducteur sur une seule réservation : DRIVER ; nouvelle demande : effacée', async () => {
      const driver = await fx.user({ driver: true });
      const [p1, p2] = [await fx.user(), await fx.user()];
      const t = await makeTrip(s, driver, { fare: 0, hours: 6 });
      const b1 = await s.bookings.create(p1.id, { tripId: t.id });
      const b2 = await s.bookings.create(p2.id, { tripId: t.id });
      await s.bookings.cancel(p1.id, b1.id);
      expect(await booking(b1.id)).toMatchObject({ cancelledBy: 'PASSENGER', cancelCause: null });
      await s.bookings.cancel(driver.id, b2.id);
      expect(await booking(b2.id)).toMatchObject({ cancelledBy: 'DRIVER', cancelCause: 'DRIVER' });
      // Le passager redemande : la réservation repart de zéro.
      const again = await s.bookings.create(p2.id, { tripId: t.id });
      expect(await booking(again.id)).toMatchObject({ status: 'PENDING', cancelledBy: null, cancelCause: null });
    });

    it('annulation par l’administration : cause ADMIN', async () => {
      const x = await scenario();
      await s.adminInsights.cancelTrip(superAdmin.id, x.trip.id, 'Trajet douteux');
      expect(await trip(x.trip.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'ADMIN' });
      expect(await booking(x.a.id)).toMatchObject({ cancelCause: 'ADMIN' });
      const note = await s.prisma.notification.findFirstOrThrow({ where: { userId: x.pending.id, type: 'TRIP_CANCELLED' } });
      expect(note.payload).toMatchObject({ cause: 'ADMIN' });
    });

    it('suspension par un administrateur : date, motif, cause DRIVER_SUSPENDED, bilan au format du contrat', async () => {
      const x = await scenario();
      const before = new Date();
      const res = await adminDrivers.setSuspended(superAdmin.id, x.driver.id, true, '  Plainte de passagers  ');
      // Forme historique conservée…
      expect(res).toMatchObject({ userId: x.driver.id, suspended: true, suspendedFor: 'ADMIN', cancelledTrips: 1, notifiedBookings: 3, searching: 1, failedTrips: [] });
      // … et bilan du contrat M7.
      expect(res).toMatchObject({ cancelled: 1, notified: 3, searching: 1, failed: [], refundedPassengers: 1 });

      const driver = await s.prisma.driver.findUniqueOrThrow({ where: { userId: x.driver.id } });
      expect(driver).toMatchObject({ suspended: true, suspendedFor: 'ADMIN', suspensionReason: 'Plainte de passagers' });
      expect(driver.suspendedAt!.getTime()).toBeGreaterThanOrEqual(before.getTime() - 1000);
      expect(await trip(x.trip.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'DRIVER_SUSPENDED' });
      expect(await booking(x.a.id)).toMatchObject({ cancelCause: 'DRIVER_SUSPENDED' });
      expect((await s.prisma.notification.findFirstOrThrow({ where: { userId: x.accepted.id, type: 'TRIP_CANCELLED' } })).payload).toMatchObject({ cause: 'DRIVER_SUSPENDED', searching: true });
      expect((await get(`/reservations/${x.p.id}`, await who(x.pending))).body.cancelCause).toBe('DRIVER_SUSPENDED');
    });

    it('GET /drivers/me : suspendedAt, suspensionReason et cancelledTrips seulement tant que le conducteur est suspendu', async () => {
      const x = await scenario();
      const auth = await who(x.driver);
      const healthy = (await get('/drivers/me', auth).expect(200)).body;
      for (const key of ['suspendedAt', 'suspensionReason', 'cancelledTrips']) expect(healthy).not.toHaveProperty(key);
      expect(healthy).toMatchObject({ suspended: false, status: 'APPROVED' });

      await adminDrivers.setSuspended(superAdmin.id, x.driver.id, true, 'Contrôle routier');
      const me = (await get('/drivers/me', auth).expect(200)).body;
      expect(me).toMatchObject({ suspended: true, status: 'SUSPENDED', suspensionReason: 'Contrôle routier', cancelledTrips: { count: 1, refundedPassengers: 1, refundedXof: 1000 } });
      expect(typeof me.suspendedAt).toBe('string');
      // Anciens champs toujours là.
      for (const old of ['userId', 'verificationStatus', 'suspendedFor', 'documents', 'vehicles', 'requiredDocuments', 'eligibility', 'complementsRequested']) expect(me).toHaveProperty(old);

      // La recherche de remplacement n'a rien donné : le passager accepté est remboursé, le bilan suit.
      const rc = await s.prisma.replacementCase.findFirstOrThrow({ where: { bookingId: x.a.id } });
      expect(await s.replacement.refundCase(rc.id, 'REFUND_NO_ALTERNATIVE')).toBe(true); // aucun trajet de remplacement trouvé
      expect((await get('/drivers/me', auth)).body.cancelledTrips).toEqual({ count: 1, refundedPassengers: 2, refundedXof: 2000 });

      // Réactivation : tout s'efface, et les trajets annulés le restent.
      const back = await adminDrivers.setSuspended(superAdmin.id, x.driver.id, false);
      expect(back).toMatchObject({ suspended: false, suspendedFor: null });
      expect(back).not.toHaveProperty('refundedPassengers');
      expect(await s.prisma.driver.findUniqueOrThrow({ where: { userId: x.driver.id } })).toMatchObject({ suspendedAt: null, suspensionReason: null });
      const after = (await get('/drivers/me', auth)).body;
      for (const key of ['suspendedAt', 'suspensionReason', 'cancelledTrips']) expect(after).not.toHaveProperty(key);
      expect((await trip(x.trip.id)).status).toBe('CANCELLED');
    });

    it('cancelledTrips ne compte que la suspension EN COURS, pas celle d’avant', async () => {
      const driver = await fx.user({ driver: true });
      await makeTrip(s, driver, { fare: 0 });
      await adminDrivers.setSuspended(superAdmin.id, driver.id, true, 'Première');
      await adminDrivers.setSuspended(superAdmin.id, driver.id, false);
      await s.prisma.driver.update({ where: { userId: driver.id }, data: { verificationStatus: 'VERIFIED' } });
      await makeTrip(s, driver, { fare: 0, hours: 5 });
      await new Promise((r) => setTimeout(r, 20));
      await adminDrivers.setSuspended(superAdmin.id, driver.id, true, 'Seconde');
      const me = (await get('/drivers/me', await who(driver))).body;
      expect(me.cancelledTrips.count).toBe(1);
      expect(me.suspensionReason).toBe('Seconde');
    });

    it('une suspension déjà en cours garde sa date d’origine quand l’administrateur la renouvelle', async () => {
      const driver = await fx.user({ driver: true });
      await adminDrivers.setSuspended(superAdmin.id, driver.id, true, 'Premier motif');
      const first = (await s.prisma.driver.findUniqueOrThrow({ where: { userId: driver.id } })).suspendedAt!;
      await new Promise((r) => setTimeout(r, 20));
      await adminDrivers.setSuspended(superAdmin.id, driver.id, true, 'Motif corrigé');
      const second = await s.prisma.driver.findUniqueOrThrow({ where: { userId: driver.id } });
      expect(second.suspendedAt!.getTime()).toBe(first.getTime());
      expect(second.suspensionReason).toBe('Motif corrigé');
    });

    it('suspension automatique pour pièce expirée : cause DOCUMENT_EXPIRED, date enregistrée, pas de motif saisi', async () => {
      const x = await scenario();
      await s.prisma.driverDocument.updateMany({ where: { driverId: x.driver.id, type: 'ID_CARD' }, data: { expiresAt: new Date(Date.now() - DAY) } });
      await expiry.suspendExpired();
      expect(await s.prisma.driver.findUniqueOrThrow({ where: { userId: x.driver.id } })).toMatchObject({ suspended: true, suspendedFor: 'DOCUMENT_EXPIRED', suspensionReason: null, suspendedAt: expect.any(Date) });
      expect(await trip(x.trip.id)).toMatchObject({ status: 'CANCELLED', cancelReason: 'DOCUMENT_EXPIRED' });
      expect(await booking(x.p.id)).toMatchObject({ cancelCause: 'DOCUMENT_EXPIRED' });
      expect((await s.prisma.notification.findFirstOrThrow({ where: { userId: x.pending.id, type: 'TRIP_CANCELLED' } })).payload).toMatchObject({ cause: 'DOCUMENT_EXPIRED' });
      const me = (await get('/drivers/me', await who(x.driver))).body;
      expect(me).toMatchObject({ status: 'EXPIRED', suspensionReason: null, cancelledTrips: { count: 1, refundedPassengers: 1, refundedXof: 1000 } });
      const audit = await s.prisma.auditLog.findFirstOrThrow({ where: { action: 'DRIVER_TRIPS_CANCELLED', targetId: x.driver.id } });
      expect(audit.metadata).toMatchObject({ cause: 'DRIVER_AUTO_SUSPENDED_EXPIRED_DOCUMENT', cancelledTrips: 1, refundedPassengers: 1, refundedXof: 1000 });
    });

    it('le rattrapage quotidien reprend la cause de la suspension en cours', async () => {
      const byAdmin = await fx.user({ driver: true });
      const byExpiry = await fx.user({ driver: true });
      const t1 = await makeTrip(s, byAdmin, { fare: 0 });
      const t2 = await makeTrip(s, byExpiry, { fare: 0 });
      await s.prisma.driver.update({ where: { userId: byAdmin.id }, data: { suspended: true, suspendedFor: 'ADMIN' } });
      await s.prisma.driver.update({ where: { userId: byExpiry.id }, data: { suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' } });
      await expiry.cancelTripsOfSuspendedDrivers();
      expect((await trip(t1.id)).cancelReason).toBe('DRIVER_SUSPENDED');
      expect((await trip(t2.id)).cancelReason).toBe('DOCUMENT_EXPIRED');
    });

    it('suspension du COMPTE (administrateur) : les trajets sont annulés pour cause DRIVER_SUSPENDED', async () => {
      const x = await scenario();
      await s.adminUsers.setSuspended(superAdmin.id, x.driver.id, true, 'Fraude');
      expect((await trip(x.trip.id)).cancelReason).toBe('DRIVER_SUSPENDED');
    });

    it('GET /trips et GET /trips/history : cancelReason, cancelledAt, refundedPassengers, refundedXof par trajet annulé', async () => {
      const x = await scenario();
      const live = await makeTrip(s, x.driver, { fare: 0, hours: 9 });
      await kit.api().post(`/api/v1/trips/${x.trip.id}/cancel`).set('Authorization', await who(x.driver)).expect(200);
      const auth = await who(x.driver);

      for (const path of ['/trips', '/trips/history']) {
        const body = (await get(path, auth).expect(200)).body;
        const cancelled = body.items.find((t: { id: string }) => t.id === x.trip.id);
        expect(cancelled).toMatchObject({ status: 'CANCELLED', cancelReason: 'DRIVER', refundedPassengers: 1, refundedXof: 1000, phase: 'PAST' });
        expect(typeof cancelled.cancelledAt).toBe('string');
        const alive = body.items.find((t: { id: string }) => t.id === live.id);
        expect(alive).toMatchObject({ status: 'SCHEDULED', cancelReason: null, cancelledAt: null, refundedPassengers: 0, refundedXof: 0 });
        // Non-régression : champs historiques.
        for (const old of ['originLabel', 'destinationLabel', 'departureAt', 'seatsTotal', 'seatsAvailable', 'fareXof', 'full']) expect(alive).toHaveProperty(old);
      }
      const history = (await get('/trips/history', auth)).body.items.find((t: { id: string }) => t.id === x.trip.id);
      for (const old of ['passengerCount', 'seatsBooked', 'pendingRequests', 'earnings', 'vehicle', 'archivedAt']) expect(history).toHaveProperty(old);

      // Le passager accepté est remboursé plus tard, faute de remplacement : le trajet l'affiche aussitôt.
      const rc = await s.prisma.replacementCase.findFirstOrThrow({ where: { bookingId: x.a.id } });
      expect(await s.replacement.refundCase(rc.id, 'REFUND_NO_ALTERNATIVE')).toBe(true); // aucun trajet de remplacement trouvé
      const later = (await get('/trips/history', auth)).body.items.find((t: { id: string }) => t.id === x.trip.id);
      expect(later).toMatchObject({ refundedPassengers: 2, refundedXof: 2000 });
    });

    it('un passager transféré sur un autre trajet n’est pas compté comme remboursé', async () => {
      const x = await scenario();
      const other = await fx.user({ driver: true });
      await makeTrip(s, other, { fare: 1000, hours: 6 });
      await adminDrivers.setSuspended(superAdmin.id, x.driver.id, true, 'Contrôle');
      const rc = await s.prisma.replacementCase.findFirstOrThrow({ where: { bookingId: x.a.id } });
      await s.replacement.processCase(rc.id);
      const offer = await s.prisma.replacementOffer.findFirstOrThrow({ where: { bookingId: x.a.id } });
      await s.replacementTransfer.transfer(x.accepted.id, x.a.id, offer.id);
      expect((await get('/drivers/me', await who(x.driver))).body.cancelledTrips).toEqual({ count: 1, refundedPassengers: 1, refundedXof: 1000 });
    });

    it('POST /admin/drivers/:id/suspension et son alias /suspend renvoient le même bilan', async () => {
      for (const route of ['suspension', 'suspend']) {
        const x = await scenario();
        const res = await kit.api().post(`/api/v1/admin/drivers/${x.driver.id}/${route}`).set('Authorization', tok.moderation).send({ suspended: true, reason: 'Plainte' }).expect(200);
        expect(res.body).toMatchObject({ suspended: true, cancelled: 1, notified: 3, searching: 1, failed: [], refundedPassengers: 1, cancelledTrips: 1, failedTrips: [] });
      }
      await kit.api().post('/api/v1/admin/drivers/x/suspend').set('Authorization', tok.moderation).send({ suspended: true }).expect(400);
    });
  });

  // ================================================================== M6
  describe('M6 : devise dans la recherche et le devis', () => {
    const query = (extra = '') =>
      `originLat=${COTONOU.lat}&originLng=${COTONOU.lng}&destLat=${PORTO_NOVO.lat}&destLng=${PORTO_NOVO.lng}&departAt=${encodeURIComponent(hours(3).toISOString())}&windowMin=240${extra}`;

    it('chaque résultat de GET /search/trips et /trips/search porte currencyCode, sans perdre ses champs', async () => {
      const bjDriver = await fx.user({ driver: true });
      const bjTrip = await makeTrip(s, bjDriver, { fare: 1500 });
      const mlDriver = await fx.user({ driver: true });
      await s.prisma.user.update({ where: { id: mlDriver.id }, data: { countryId: ml.id } });
      const mlTrip = await makeTrip(s, mlDriver, { fare: 2500 });
      expect(mlTrip.currencyCode).toBe('XAF');

      const seeker = await who(await fx.user());
      for (const path of [`/search/trips?${query()}`, `/trips/search?${query()}`]) {
        const body = (await get(path, seeker).expect(200)).body;
        const byId = new Map(body.results.map((r: { tripId: string }) => [r.tripId, r]));
        expect(byId.get(bjTrip.id)).toMatchObject({ currencyCode: 'XOF', fareXof: 1500, bookingMode: 'MANUAL', seatsAvailable: 3 });
        expect(byId.get(mlTrip.id)).toMatchObject({ currencyCode: 'XAF', fareXof: 2500 });
        for (const r of body.results) expect(typeof r.currencyCode).toBe('string');
        for (const old of ['score', 'departureAt', 'originLabel', 'origin', 'driver', 'vehicle', 'seatsRequested']) expect(byId.get(bjTrip.id)).toHaveProperty(old);
      }
    });

    it('GET /bookings/quote renvoie la devise du trajet', async () => {
      const mlDriver = await fx.user({ driver: true });
      await s.prisma.user.update({ where: { id: mlDriver.id }, data: { countryId: ml.id } });
      const t = await makeTrip(s, mlDriver, { fare: 2500 });
      const bjTrip = await makeTrip(s, await fx.user({ driver: true }), { fare: 1000 });
      const auth = await who(await fx.user());
      const q = await get(`/bookings/quote?tripId=${t.id}&seats=2`, auth).expect(200);
      expect(q.body).toMatchObject({ tripId: t.id, currencyCode: 'XAF', priceXof: 2500, seats: 2, cancellationVersion: expect.any(Number), commissionVersion: expect.any(Number) });
      expect((await get(`/bookings/quote?tripId=${bjTrip.id}`, auth)).body.currencyCode).toBe('XOF');
    });
  });

  // ================================================================== M7
  describe('M7 : back-office, files et compteurs', () => {
    const dashboard = async () => (await get('/admin/dashboard/verification', tok.verification).expect(200)).body as Record<string, number>;
    const pendingDoc = (driverId: string, o: { type?: 'ID_CARD' | 'INSURANCE' | 'VEHICLE_REGISTRATION'; vehicleId?: string; createdAt?: Date; expiresAt?: Date | null; status?: 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' } = {}) =>
      s.prisma.driverDocument.create({
        data: { driverId, vehicleId: o.vehicleId, type: o.type ?? 'ID_CARD', storageKey: `t/${driverId}/${Math.random()}`, status: o.status ?? 'SUBMITTED', createdAt: o.createdAt, expiresAt: o.expiresAt },
      });

    describe('rôles et pagination', () => {
      const routes = ['/admin/documents/pending', '/admin/vehicles/blocked', '/admin/trips/suspension-cancelled', '/admin/dashboard/verification'];
      it('refuse les anonymes et les non-administrateurs', async () => {
        const member = await who(await fx.user());
        for (const r of routes) {
          await get(r).expect(401);
          await get(r, member).expect(403);
        }
      });
      it('A11, A12, A22 : VERIFICATION, SUPPORT, SUPER_ADMIN ; A13 : MODERATION, SUPPORT, FINANCE, SUPER_ADMIN', async () => {
        const allowed: Record<string, string[]> = {
          '/admin/documents/pending': ['verification', 'support', 'super'],
          '/admin/vehicles/blocked': ['verification', 'support', 'super'],
          '/admin/dashboard/verification': ['verification', 'support', 'super'],
          '/admin/trips/suspension-cancelled': ['moderation', 'support', 'finance', 'super'],
        };
        for (const [route, ok] of Object.entries(allowed)) {
          for (const role of ['super', 'verification', 'support', 'moderation', 'finance'] as const) {
            await get(route, tok[role]).expect(ok.includes(role) ? 200 : 403);
          }
        }
      });
      it('take/skip validés : défaut 20, maximum 100, valeurs invalides refusées (400)', async () => {
        for (const r of routes.slice(0, 3)) {
          await get(`${r}?take=101`, tok.super).expect(400);
          await get(`${r}?take=0`, tok.super).expect(400);
          await get(`${r}?skip=-1`, tok.super).expect(400);
          await get(`${r}?take=abc`, tok.super).expect(400);
          await get(`${r}?take=100&skip=0`, tok.super).expect(200);
        }
        expect((await get('/admin/documents/pending', tok.super)).body.items.length).toBeLessThanOrEqual(20);
      });
      it('les routes voisines existantes fonctionnent toujours (pas de capture par :id)', async () => {
        await get('/admin/vehicles/pending', tok.verification).expect(200);
        await get('/admin/trips', tok.super).expect(200);
        const x = await scenario();
        await get(`/admin/trips/${x.trip.id}`, tok.super).expect(200);
        await get('/admin/trips/pas-un-uuid', tok.super).expect(400);
      });
    });

    describe('A11 : pièces en attente', () => {
      it('du plus ancien au plus récent, avec nom, plaque, pays ; filtres countryId et type ; total', async () => {
        const d1 = await fx.user({ driver: true });
        const d2 = await fx.user({ driver: true });
        await s.prisma.user.updateMany({ where: { id: { in: [d1.id, d2.id] } }, data: { countryId: ml.id } });
        const old = await pendingDoc(d1.id, { type: 'ID_CARD', createdAt: new Date(Date.now() - 5 * DAY), expiresAt: new Date(Date.now() + 100 * DAY) });
        const recent = await pendingDoc(d2.id, { type: 'INSURANCE', vehicleId: d2.vehicleId, createdAt: new Date(Date.now() - 1 * DAY), status: 'UNDER_REVIEW' });
        await pendingDoc(d1.id, { type: 'INSURANCE', vehicleId: d1.vehicleId, status: 'VERIFIED' }); // déjà examinée : absente

        const res = await get(`/admin/documents/pending?countryId=${ml.id}`, tok.verification).expect(200);
        expect(res.body.total).toBe(2);
        expect(res.body.items).toHaveLength(2);
        expect(res.body.items.map((i: { id: string }) => i.id)).toEqual([old.id, recent.id]);
        expect(res.body.items[0]).toEqual({
          id: old.id, type: 'ID_CARD', vehicleId: null, plate: null, driverId: d1.id, driverName: (await s.prisma.user.findUniqueOrThrow({ where: { id: d1.id } })).firstName,
          countryId: ml.id, createdAt: old.createdAt.toISOString(), expiresAt: old.expiresAt!.toISOString(),
        });
        const veh = await s.prisma.vehicle.findUniqueOrThrow({ where: { id: d2.vehicleId } });
        expect(res.body.items[1]).toMatchObject({ type: 'INSURANCE', vehicleId: d2.vehicleId, plate: veh.plate, expiresAt: null, countryId: ml.id });

        const onlyInsurance = await get(`/admin/documents/pending?countryId=${ml.id}&type=INSURANCE`, tok.support).expect(200);
        expect(onlyInsurance.body).toMatchObject({ total: 1, items: [{ id: recent.id }] });
        const page = await get(`/admin/documents/pending?countryId=${ml.id}&take=1&skip=1`, tok.super).expect(200);
        expect(page.body.total).toBe(2);
        expect(page.body.items.map((i: { id: string }) => i.id)).toEqual([recent.id]);
        expect((await get(`/admin/documents/pending?countryId=${BJ}&type=INSURANCE&take=100`, tok.super)).body.items.some((i: { id: string }) => i.id === recent.id)).toBe(false);
        await get('/admin/documents/pending?type=SELFIE', tok.super).expect(400);
        await get('/admin/documents/pending?countryId=bénin', tok.super).expect(400);
      });
    });

    describe('A12 : véhicules bloqués', () => {
      it('liste les véhicules actifs aux pièces non conformes, avec les états MISSING, EXPIRED, REJECTED, PENDING', async () => {
        const missing = await fx.user({ driver: true, vehicleDocuments: false });
        const expired = await fx.user({ driver: true });
        const mixed = await fx.user({ driver: true, vehicleDocuments: false });
        const healthy = await fx.user({ driver: true });
        const inactive = await fx.user({ driver: true, vehicleDocuments: false });
        await s.prisma.vehicle.update({ where: { id: inactive.vehicleId }, data: { active: false } });
        await s.prisma.driverDocument.updateMany({ where: { vehicleId: expired.vehicleId, type: 'INSURANCE' }, data: { expiresAt: new Date(Date.now() - 10 * DAY) } });
        await pendingDoc(mixed.id, { type: 'VEHICLE_REGISTRATION', vehicleId: mixed.vehicleId, status: 'SUBMITTED', createdAt: new Date(Date.now() - 2 * DAY) });
        await s.prisma.driverDocument.create({ data: { driverId: mixed.id, vehicleId: mixed.vehicleId, type: 'INSURANCE', storageKey: `t/${mixed.id}/ins`, status: 'REJECTED', expiresAt: new Date(Date.now() + 100 * DAY), createdAt: new Date(Date.now() - 3 * DAY) } });
        const mine = [missing, expired, mixed, healthy, inactive].map((u) => u.id);

        const body = (await get('/admin/vehicles/blocked?take=100', tok.verification).expect(200)).body;
        const items = body.items.filter((i: { driverId: string }) => mine.includes(i.driverId));
        expect(body.total).toBeGreaterThanOrEqual(3);
        expect(items.map((i: { driverId: string }) => i.driverId).sort()).toEqual([missing.id, expired.id, mixed.id].sort()); // ni le véhicule en règle, ni l'inactif

        const by = (id: string) => items.find((i: { driverId: string }) => i.driverId === id);
        expect(by(missing.id).reasons).toEqual([{ type: 'VEHICLE_REGISTRATION', state: 'MISSING' }, { type: 'INSURANCE', state: 'MISSING' }]);
        expect(by(expired.id).reasons).toEqual([{ type: 'INSURANCE', state: 'EXPIRED' }]);
        expect(by(mixed.id).reasons).toEqual([{ type: 'VEHICLE_REGISTRATION', state: 'PENDING' }, { type: 'INSURANCE', state: 'REJECTED' }]);
        expect(by(expired.id)).toMatchObject({ vehicleId: expired.vehicleId, driverName: expect.stringMatching(/^U\d+$/) });
        expect(Object.keys(by(expired.id)).sort()).toEqual(['driverId', 'driverName', 'driverPhone', 'plate', 'reasons', 'since', 'vehicleId']);
        // Numéro masqué comme partout dans le back-office.
        expect(by(expired.id).driverPhone).toMatch(/••/);
        const phone = (await s.prisma.user.findUniqueOrThrow({ where: { id: expired.id } })).phone;
        expect(by(expired.id).driverPhone).not.toContain(phone.slice(4, 10));
        // « depuis » : l'échéance de l'assurance pour la pièce expirée.
        expect(new Date(by(expired.id).since).getTime()).toBeCloseTo(Date.now() - 10 * DAY, -4);
        // Du plus ancien blocage au plus récent.
        const sinces = body.items.map((i: { since: string | null }) => i.since ?? '9');
        expect([...sinces].sort()).toEqual(sinces);

        // Le conducteur n'est plus bloqué dès que ses pièces sont en règle.
        await fx.vehicleDocuments(missing.id, missing.vehicleId);
        const again = (await get('/admin/vehicles/blocked?take=100', tok.verification)).body;
        expect(again.items.some((i: { driverId: string }) => i.driverId === missing.id)).toBe(false);
      });

      it('le pays fixe les pièces exigées : une pièce de plus exigée bloque les véhicules du pays', async () => {
        const d = await fx.user({ driver: true });
        await s.prisma.user.update({ where: { id: d.id }, data: { countryId: ml.id } });
        const list = async () => (await get('/admin/vehicles/blocked?take=100', tok.verification)).body.items.filter((i: { driverId: string }) => i.driverId === d.id);
        expect(await list()).toHaveLength(0);
        await appSettings.set('drivers.documents', { version: 2, vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE', 'TECHNICAL_INSPECTION'] }, ml.id);
        try {
          expect((await list())[0].reasons).toEqual([{ type: 'TECHNICAL_INSPECTION', state: 'MISSING' }]);
        } finally {
          await appSettings.clearForCountry('drivers.documents', ml.id);
        }
        expect(await list()).toHaveLength(0);
      });
    });

    describe('A22 : compteurs de vérification', () => {
      it('pendingDocuments, blockedDrivers, blockedVehicles, documentsExpiringIn30Days suivent les données', async () => {
        const before = await dashboard();
        expect(Object.keys(before).sort()).toEqual(['blockedDrivers', 'blockedVehicles', 'documentsExpiringIn30Days', 'pendingDocuments']);

        const d = await fx.user({ driver: true, vehicleDocuments: false }); // un conducteur dont le seul véhicule est bloqué
        const two = await fx.user({ driver: true }); // deux véhicules : un bloqué, un en règle → pas « conducteur bloqué »
        const v2 = await s.prisma.vehicle.create({ data: { driverId: two.id, plate: `Y${Date.now() % 1e7}`, brand: 'Kia', model: 'Rio', color: 'Gris', seats: 4 } });
        expect(v2.id).toBeTruthy();
        await pendingDoc(d.id, { type: 'ID_CARD' });
        await pendingDoc(two.id, { type: 'INSURANCE', vehicleId: two.vehicleId, expiresAt: new Date(Date.now() + 10 * DAY), status: 'UNDER_REVIEW' });
        await pendingDoc(two.id, { type: 'ID_CARD', status: 'VERIFIED', expiresAt: new Date(Date.now() + 20 * DAY) }); // expire bientôt
        await pendingDoc(two.id, { type: 'ID_CARD', status: 'VERIFIED', expiresAt: new Date(Date.now() + 60 * DAY) }); // pas assez proche

        const after = await dashboard();
        expect(after.pendingDocuments - before.pendingDocuments).toBe(2);
        expect(after.documentsExpiringIn30Days - before.documentsExpiringIn30Days).toBe(2); // l'assurance en examen (10 j) et la pièce à 20 j
        expect(after.blockedVehicles - before.blockedVehicles).toBe(2); // le véhicule de d, et le second véhicule de `two` (sans pièces)
        expect(after.blockedDrivers - before.blockedDrivers).toBe(1);
        // Le compteur de la file est celui du tableau de bord.
        expect((await get('/admin/vehicles/blocked?take=1', tok.verification)).body.total).toBe(after.blockedVehicles);
        expect((await get('/admin/documents/pending?take=1', tok.verification)).body.total).toBe(after.pendingDocuments);
      });
    });

    describe('A13 : trajets annulés par une suspension', () => {
      it('liste les trajets annulés par suspension, avec cause, passagers et sort des remplacements ; filtre outcome', async () => {
        const x = await scenario();
        const plain = await scenario(); // annulation par le conducteur : n'est pas une suspension
        await kit.api().post(`/api/v1/trips/${plain.trip.id}/cancel`).set('Authorization', await who(plain.driver)).expect(200);
        await adminDrivers.setSuspended(superAdmin.id, x.driver.id, true, 'Plainte');

        const find = async (qs = '') => {
          const body = (await get(`/admin/trips/suspension-cancelled?take=100${qs}`, tok.moderation).expect(200)).body;
          return { body, item: body.items.find((i: { tripId: string }) => i.tripId === x.trip.id) };
        };
        let { body, item } = await find();
        expect(body.items.some((i: { tripId: string }) => i.tripId === plain.trip.id)).toBe(false);
        const driverName = (await s.prisma.user.findUniqueOrThrow({ where: { id: x.driver.id } })).firstName;
        expect(item).toEqual({
          tripId: x.trip.id, cancelledAt: (await trip(x.trip.id)).cancelledAt!.toISOString(), cause: 'DRIVER_SUSPENDED', driverId: x.driver.id,
          driverName, originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: x.trip.departureAt.toISOString(),
          bookings: 3, replacement: { transferred: 0, refunded: 1, searching: 1, failed: 0 },
        });
        // Du plus récent au plus ancien.
        const dates = body.items.map((i: { cancelledAt: string }) => i.cancelledAt);
        expect([...dates].sort().reverse()).toEqual(dates);

        const searching = await get('/admin/trips/suspension-cancelled?outcome=searching&take=100', tok.support).expect(200);
        expect(searching.body.items.some((i: { tripId: string }) => i.tripId === x.trip.id)).toBe(true);
        const transferred = await get('/admin/trips/suspension-cancelled?outcome=transferred&take=100', tok.support);
        expect(transferred.body.items.some((i: { tripId: string }) => i.tripId === x.trip.id)).toBe(false);
        expect((await get('/admin/trips/suspension-cancelled?outcome=failed&take=100', tok.support)).body.items.some((i: { tripId: string }) => i.tripId === x.trip.id)).toBe(false);

        // Plus de remplacement : le passager accepté est remboursé.
        const rc = await s.prisma.replacementCase.findFirstOrThrow({ where: { bookingId: x.a.id } });
        expect(await s.replacement.refundCase(rc.id, 'REFUND_NO_ALTERNATIVE')).toBe(true); // aucun trajet de remplacement trouvé
        ({ item } = await find());
        expect(item.replacement).toEqual({ transferred: 0, refunded: 2, searching: 0, failed: 0 });
        expect((await get('/admin/trips/suspension-cancelled?outcome=searching&take=100', tok.support)).body.items.some((i: { tripId: string }) => i.tripId === x.trip.id)).toBe(false);

        // Un remboursement qui échoue est un « échec à reprendre ».
        const refund = await s.prisma.refund.findFirstOrThrow({ where: { payment: { bookingId: x.a.id } } });
        await s.prisma.refund.update({ where: { id: refund.id }, data: { status: 'FAILED' } });
        ({ item } = await find());
        expect(item.replacement).toEqual({ transferred: 0, refunded: 1, searching: 0, failed: 1 });
        const failed = await get('/admin/trips/suspension-cancelled?outcome=failed&take=100', tok.moderation).expect(200);
        expect(failed.body.items.some((i: { tripId: string }) => i.tripId === x.trip.id)).toBe(true);
        expect(failed.body.items.every((i: { replacement: { failed: number } }) => i.replacement.failed > 0)).toBe(true);
        expect(failed.body.total).toBe(failed.body.items.length);
        await get('/admin/trips/suspension-cancelled?outcome=nimporte', tok.moderation).expect(400);
      });

      it('suspension automatique (pièce expirée) : cause DOCUMENT_EXPIRED, et pagination', async () => {
        const x = await scenario();
        await s.prisma.driverDocument.updateMany({ where: { driverId: x.driver.id, type: 'DRIVING_LICENSE' }, data: { expiresAt: new Date(Date.now() - DAY) } });
        await expiry.suspendExpired();
        const body = (await get('/admin/trips/suspension-cancelled?take=100', tok.moderation)).body;
        expect(body.items.find((i: { tripId: string }) => i.tripId === x.trip.id)).toMatchObject({ cause: 'DOCUMENT_EXPIRED', bookings: 3 });
        const one = (await get('/admin/trips/suspension-cancelled?take=1&skip=0', tok.moderation)).body;
        expect(one.items).toHaveLength(1);
        expect(one.total).toBe(body.total);
        expect((await get(`/admin/trips/suspension-cancelled?take=1&skip=${body.total}`, tok.moderation)).body.items).toEqual([]);
      });
    });
  });
});
