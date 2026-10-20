/** Mode de réservation par trajet (cahier des charges 3.6) : automatique ou manuel, défaut = préférence du conducteur — PostGIS réel. */
import { bootApp } from './http-kit';
import { GOOD_PHONE, paymentKit } from './payments.helpers';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Mode de réservation (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);

  jest.setTimeout(120_000);
  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    try {
      await fx.cleanup();
    } finally {
      await s.prisma.$disconnect();
    }
  });

  const setAutoAccept = (userId: string, autoAccept: boolean) => s.prisma.userPreference.update({ where: { userId }, data: { autoAccept } });
  const booking = (id: string) => s.prisma.booking.findUniqueOrThrow({ where: { id } });
  const seatsLeft = async (tripId: string) => (await s.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;

  describe('mode d’un nouveau trajet', () => {
    it('par défaut : la préférence du conducteur (manuel sans acceptation automatique)', async () => {
      const driver = await fx.user({ driver: true });
      expect((await makeTrip(s, driver, { fare: 0 })).bookingMode).toBe('MANUAL');
      await setAutoAccept(driver.id, true);
      expect((await makeTrip(s, driver, { fare: 0, hours: 4 })).bookingMode).toBe('AUTOMATIC');
    });

    it('le mode demandé prime sur la préférence, dans les deux sens', async () => {
      const auto = await fx.user({ driver: true });
      await setAutoAccept(auto.id, true);
      expect((await makeTrip(s, auto, { fare: 0, bookingMode: 'MANUAL' })).bookingMode).toBe('MANUAL');
      const manual = await fx.user({ driver: true });
      expect((await makeTrip(s, manual, { fare: 0, bookingMode: 'AUTOMATIC' })).bookingMode).toBe('AUTOMATIC');
    });

    it('une préférence modifiée plus tard ne change pas les trajets existants', async () => {
      const driver = await fx.user({ driver: true });
      const t = await makeTrip(s, driver, { fare: 0 });
      await setAutoAccept(driver.id, true);
      expect((await s.trips.detail(t.id, driver.id)).bookingMode).toBe('MANUAL');
    });

    it('un brouillon garde son mode jusqu’à la publication', async () => {
      const driver = await fx.user({ driver: true });
      const draft = await makeTrip(s, driver, { fare: 0, draft: true, bookingMode: 'AUTOMATIC' });
      expect((await s.lifecycle.publish(driver.id, draft.id)).bookingMode).toBe('AUTOMATIC');
    });
  });

  describe('traitement des demandes', () => {
    it('manuel : la demande attend la décision du conducteur', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const t = await makeTrip(s, driver, { fare: 0, bookingMode: 'MANUAL' });
      const b = await s.bookings.create(pax.id, { tripId: t.id });
      expect(b.status).toBe('PENDING');
      expect(await booking(b.id)).toMatchObject({ bookingModeSnapshot: 'MANUAL' });
      expect(await seatsLeft(t.id)).toBe(3);
    });

    it('automatique : la demande est acceptée d’office et la place est prise', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const t = await makeTrip(s, driver, { fare: 0, bookingMode: 'AUTOMATIC' });
      await s.bookings.create(pax.id, { tripId: t.id });
      const b = await s.prisma.booking.findFirstOrThrow({ where: { tripId: t.id, passengerId: pax.id } });
      expect(b).toMatchObject({ status: 'ACCEPTED', bookingModeSnapshot: 'AUTOMATIC' });
      expect(await seatsLeft(t.id)).toBe(2);
      expect(await s.prisma.bookingEvent.findMany({ where: { bookingId: b.id }, select: { type: true } })).toEqual(
        expect.arrayContaining([{ type: 'REQUESTED' }, { type: 'ACCEPTED' }]),
      );
    });

    it('automatique et payant : acceptée une fois les fonds en séquestre, pas avant', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const t = await makeTrip(s, driver, { fare: 1000, bookingMode: 'AUTOMATIC' });
      const b = await s.bookings.create(pax.id, { tripId: t.id });
      expect(b.status).toBe('AWAITING_PAYMENT');
      expect(await seatsLeft(t.id)).toBe(3);
      await k.pay(pax, b.id);
      expect(await booking(b.id)).toMatchObject({ status: 'ACCEPTED', bookingModeSnapshot: 'AUTOMATIC' });
      expect(await seatsLeft(t.id)).toBe(2);
    });

    it('la dernière place : une seule acceptation, jamais de place négative', async () => {
      const driver = await fx.user({ driver: true });
      const [a, b] = [await fx.user(), await fx.user()];
      const t = await makeTrip(s, driver, { fare: 0, seats: 1, bookingMode: 'AUTOMATIC' });
      const results = await Promise.allSettled([s.bookings.create(a.id, { tripId: t.id }), s.bookings.create(b.id, { tripId: t.id })]);
      expect(results.length).toBe(2);
      const accepted = await s.prisma.booking.count({ where: { tripId: t.id, status: 'ACCEPTED' } });
      expect(accepted).toBe(1);
      expect(await seatsLeft(t.id)).toBe(0);
      // L'autre demande n'a pas pris de place : refusée d'emblée, ou en attente d'une décision manuelle qui échouera.
      const others = await s.prisma.booking.findMany({ where: { tripId: t.id, status: { not: 'ACCEPTED' } } });
      for (const o of others) expect(o.status).toBe('PENDING');
    });
  });

  describe('changement de mode', () => {
    it('vaut pour les nouvelles demandes ; une demande garde le mode qu’elle a vu', async () => {
      const driver = await fx.user({ driver: true });
      const [first, second, third] = [await fx.user(), await fx.user(), await fx.user()];
      const t = await makeTrip(s, driver, { fare: 0, bookingMode: 'MANUAL' });
      const pending = await s.bookings.create(first.id, { tripId: t.id });

      const updated = await s.trips.update(driver.id, t.id, { bookingMode: 'AUTOMATIC' });
      expect(updated.bookingMode).toBe('AUTOMATIC');
      expect((await booking(pending.id)).status).toBe('PENDING'); // déjà transmise : au conducteur de décider
      await s.bookings.create(second.id, { tripId: t.id });
      expect((await s.prisma.booking.findFirstOrThrow({ where: { tripId: t.id, passengerId: second.id } })).status).toBe('ACCEPTED');

      await s.trips.update(driver.id, t.id, { bookingMode: 'MANUAL' });
      await s.bookings.create(third.id, { tripId: t.id });
      expect((await s.prisma.booking.findFirstOrThrow({ where: { tripId: t.id, passengerId: third.id } })).status).toBe('PENDING');
    });

    it('une demande en attente de paiement suit le mode annoncé au passager, pas celui d’après', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const t = await makeTrip(s, driver, { fare: 1000, bookingMode: 'MANUAL' });
      const b = await s.bookings.create(pax.id, { tripId: t.id });
      await s.trips.update(driver.id, t.id, { bookingMode: 'AUTOMATIC' });
      await k.pay(pax, b.id);
      expect(await booking(b.id)).toMatchObject({ status: 'PENDING', bookingModeSnapshot: 'MANUAL' });
    });

    it('refuse une valeur inconnue', async () => {
      const driver = await fx.user({ driver: true });
      const t = await makeTrip(s, driver, { fare: 0 });
      await expect(s.trips.update(driver.id, t.id, { bookingMode: 'AUTRE' as never })).rejects.toBeDefined();
    });
  });

  describe('recherche', () => {
    const search = (userId: string, extra: Record<string, unknown> = {}) =>
      s.matching.search(userId, {
        originLat: COTONOU.lat, originLng: COTONOU.lng, destLat: PORTO_NOVO.lat, destLng: PORTO_NOVO.lng,
        departAt: hours(3), windowMin: 180, seats: 1, maxWalkM: 1500, ...extra,
      }, { log: false });

    it('chaque résultat annonce son mode, et le filtre ne garde que le mode demandé', async () => {
      const [d1, d2, pax] = [await fx.user({ driver: true }), await fx.user({ driver: true }), await fx.user()];
      const auto = await makeTrip(s, d1, { fare: 0, bookingMode: 'AUTOMATIC' });
      const manual = await makeTrip(s, d2, { fare: 0, bookingMode: 'MANUAL' });

      const all = (await search(pax.id)).results;
      expect(all.find((r) => r.tripId === auto.id)).toMatchObject({ bookingMode: 'AUTOMATIC' });
      expect(all.find((r) => r.tripId === manual.id)).toMatchObject({ bookingMode: 'MANUAL' });

      const onlyAuto = (await search(pax.id, { bookingMode: 'AUTOMATIC' })).results.map((r) => r.tripId);
      expect(onlyAuto).toContain(auto.id);
      expect(onlyAuto).not.toContain(manual.id);
      const onlyManual = (await search(pax.id, { bookingMode: 'MANUAL' })).results.map((r) => r.tripId);
      expect(onlyManual).toContain(manual.id);
      expect(onlyManual).not.toContain(auto.id);
    });
  });

  describe('trajets récurrents', () => {
    const rule = (driver: { id: string; vehicleId: string }, bookingMode?: 'AUTOMATIC' | 'MANUAL') =>
      s.recurring.create(driver.id, {
        originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
        weekdays: [1, 2, 3, 4, 5, 6, 7], departureTime: '07:30', seats: 2, fareXof: 0, vehicleId: driver.vehicleId, preexistingDeclared: true, bookingMode,
      } as never);

    it('les occurrences reprennent le mode de la règle (explicite, sinon préférence du conducteur)', async () => {
      const explicit = await fx.user({ driver: true });
      const r1 = await rule(explicit, 'AUTOMATIC');
      const occ1 = await s.prisma.trip.findMany({ where: { recurringId: r1.id } });
      expect(occ1.length).toBeGreaterThan(0);
      expect(occ1.every((t) => t.bookingMode === 'AUTOMATIC')).toBe(true);

      const byDefault = await fx.user({ driver: true });
      await setAutoAccept(byDefault.id, true);
      const r2 = await rule(byDefault);
      expect((await s.prisma.trip.findMany({ where: { recurringId: r2.id } })).every((t) => t.bookingMode === 'AUTOMATIC')).toBe(true);

      const manual = await fx.user({ driver: true });
      const r3 = await rule(manual);
      expect((await s.prisma.trip.findMany({ where: { recurringId: r3.id } })).every((t) => t.bookingMode === 'MANUAL')).toBe(true);
    });
  });

  describe('HTTP', () => {
    it('valide le mode à la création, à la modification et dans la recherche', async () => {
      const kit = await bootApp(s);
      try {
        const driver = await fx.user({ driver: true });
        const token = await kit.auth(driver.id);
        const body = {
          originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
          departureAt: hours(3).toISOString(), seats: 2, fareXof: 0, vehicleId: driver.vehicleId, preexistingDeclared: true,
        };
        const badCreate = await kit.api().post('/api/v1/trips').set('Authorization', token).send({ ...body, bookingMode: 'AUTRE' }).expect(400);
        expect(JSON.stringify(badCreate.body)).toContain('bookingMode');
        const ok = await kit.api().post('/api/v1/trips').set('Authorization', token).send({ ...body, bookingMode: 'AUTOMATIC' }).expect(201);
        expect(ok.body.bookingMode).toBe('AUTOMATIC');
        const def = await kit.api().post('/api/v1/trips').set('Authorization', token).send({ ...body, departureAt: hours(4).toISOString() }).expect(201);
        expect(def.body.bookingMode).toBe('MANUAL');

        const badPatch = await kit.api().patch(`/api/v1/trips/${def.body.id}`).set('Authorization', token).send({ bookingMode: 'AUTRE' }).expect(400);
        expect(JSON.stringify(badPatch.body)).toContain('bookingMode');
        const patched = await kit.api().patch(`/api/v1/trips/${def.body.id}`).set('Authorization', token).send({ bookingMode: 'AUTOMATIC' });
        expect([200, 201]).toContain(patched.status);
        expect(patched.body.bookingMode).toBe('AUTOMATIC');

        const q = `originLat=${COTONOU.lat}&originLng=${COTONOU.lng}&destLat=${PORTO_NOVO.lat}&destLng=${PORTO_NOVO.lng}&departAt=${encodeURIComponent(hours(3).toISOString())}&windowMin=240&seats=1`;
        const bad = await kit.api().get(`/api/v1/trips/search?${q}&bookingMode=AUTRE`).set('Authorization', token).expect(400);
        expect(JSON.stringify(bad.body)).toContain('bookingMode'); // refusé pour le mode, pas pour un autre paramètre
        await kit.api().get(`/api/v1/trips/search?${q}`).set('Authorization', token).expect(200);
        const res = await kit.api().get(`/api/v1/trips/search?${q}&bookingMode=AUTOMATIC`).set('Authorization', await kit.auth((await fx.user()).id)).expect(200);
        expect(res.body.results.every((r: { bookingMode: string }) => r.bookingMode === 'AUTOMATIC')).toBe(true);
      } finally {
        await kit.app.close();
      }
    });
  });

  it('ne casse pas le paiement ni l’acceptation manuelle d’une demande payée', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const t = await makeTrip(s, driver, { fare: 1000, bookingMode: 'MANUAL' });
    const b = await s.bookings.create(pax.id, { tripId: t.id });
    await s.payments.process(pax.id, `mode-${Date.now()}`, { bookingId: b.id, method: 'MTN_MOMO', phone: GOOD_PHONE });
    expect((await booking(b.id)).status).toBe('PENDING');
    await s.bookings.accept(driver.id, b.id);
    expect((await booking(b.id)).status).toBe('ACCEPTED');
  });
});
