/** Publication, cycle de vie, archivage, recherche étendue, recherches sauvegardées et suggestions — PostGIS réel. */
import { randomUUID } from 'crypto';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, completedBooking, fakeReviews, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Publication et recherche des trajets (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    await s.settings.set('payments.enabled', false); // les demandes sont transmises directement au conducteur
  });
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: { in: ['trips.archiveAfterDays', 'trips.searchVisibleDaysBefore', 'search.maxSaved', 'reviews.lowRatingThreshold', 'reviews.minCountForRanking', 'payments.enabled'] } } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const search = (userId: string, extra: Record<string, unknown> = {}, at = hours(3)) =>
    s.matching.search(userId, {
      originLat: COTONOU.lat, originLng: COTONOU.lng, destLat: PORTO_NOVO.lat, destLng: PORTO_NOVO.lng,
      departAt: at, windowMin: 120, seats: 1, maxWalkM: 1500, ...extra,
    }, { log: false });
  const ids = async (userId: string, extra?: Record<string, unknown>, at?: Date) => (await search(userId, extra, at)).results.map((r) => r.tripId);

  describe('brouillon et publication', () => {
    it('un brouillon est invisible (recherche, autres utilisateurs) puis visible une fois publié', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const draft = await makeTrip(s, driver, { draft: true, fare: 1500 });
      expect(draft.status).toBe('DRAFT');

      expect(await ids(pax.id)).not.toContain(draft.id);
      await expect(s.trips.detail(draft.id, pax.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.lifecycle.availableSeats(draft.id, pax.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.bookings.create(pax.id, { tripId: draft.id })).rejects.toBeInstanceOf(ConflictException);
      expect((await s.lifecycle.list(driver.id, {})).items.map((t) => t.id)).toContain(draft.id);

      const published = await s.lifecycle.publish(driver.id, draft.id);
      expect(published.status).toBe('SCHEDULED');
      expect(await ids(pax.id)).toContain(draft.id);
      await expect(s.lifecycle.publish(driver.id, draft.id)).rejects.toThrow("pas un brouillon");
    });

    it('un brouillon accepte des validations souples (départ passé) mais la publication les revérifie', async () => {
      const driver = await fx.user({ driver: true });
      const past = await s.trips.create(driver.id, {
        originLabel: 'A', destinationLabel: 'B', origin: COTONOU, destination: PORTO_NOVO,
        departureAt: new Date(Date.now() - 3_600_000), seats: 2, vehicleId: driver.vehicleId, preexistingDeclared: true, draft: true,
      });
      expect(past.status).toBe('DRAFT');
      await expect(s.lifecycle.publish(driver.id, past.id)).rejects.toBeInstanceOf(BadRequestException);
      // Corrigé, il peut être publié.
      await s.trips.update(driver.id, past.id, { departureAt: hours(5) });
      expect((await s.lifecycle.publish(driver.id, past.id)).status).toBe('SCHEDULED');
    });

    it('refuse un véhicule inactif, à la publication comme à la création directe', async () => {
      const driver = await fx.user({ driver: true });
      const draft = await makeTrip(s, driver, { draft: true });
      await s.prisma.vehicle.update({ where: { id: driver.vehicleId }, data: { active: false } });
      await expect(s.lifecycle.publish(driver.id, draft.id)).rejects.toBeInstanceOf(BadRequestException);
      await expect(makeTrip(s, driver)).rejects.toBeInstanceOf(BadRequestException);
      await s.prisma.vehicle.update({ where: { id: driver.vehicleId }, data: { active: true } });
      expect((await s.lifecycle.publish(driver.id, draft.id)).status).toBe('SCHEDULED');
    });

    it('un autre conducteur ne peut pas publier le brouillon', async () => {
      const [a, b] = [await fx.user({ driver: true }), await fx.user({ driver: true })];
      const draft = await makeTrip(s, a, { draft: true });
      await expect(s.lifecycle.publish(b.id, draft.id)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('enregistre préférences et étapes libres, modifiables tant que rien n’est accepté', async () => {
      const driver = await fx.user({ driver: true });
      const trip = await makeTrip(s, driver, {
        preferences: { smoking: false, music: 'LOW', pets: true },
        waypoints: [{ label: 'Abomey-Calavi', lat: 6.45, lng: 2.35 }, { label: 'Sèmè', lat: 6.38, lng: 2.6 }],
      });
      expect(trip.preferences).toEqual({ smoking: false, music: 'LOW', pets: true });
      expect(trip.waypoints.map((w) => w.label)).toEqual(['Abomey-Calavi', 'Sèmè']);

      const updated = await s.trips.update(driver.id, trip.id, { preferences: { luggage: 'LARGE' }, waypoints: [{ label: 'Godomey', lat: 6.4, lng: 2.33 }] });
      expect(updated.preferences).toEqual({ luggage: 'LARGE' });
      expect(updated.waypoints.map((w) => w.label)).toEqual(['Godomey']);
    });

    it('fige prix, étapes et détour dès qu’une réservation est acceptée', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await makeTrip(s, driver, { fare: 1000 });
      await s.trips.update(driver.id, trip.id, { fareXof: 1200 });
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, b.id);
      await expect(s.trips.update(driver.id, trip.id, { fareXof: 2000 })).rejects.toBeInstanceOf(ConflictException);
      await expect(s.trips.update(driver.id, trip.id, { waypoints: [] })).rejects.toBeInstanceOf(ConflictException);
      expect((await s.trips.update(driver.id, trip.id, { notes: 'Climatisé' })).notes).toBe('Climatisé');
    });
  });

  describe('suppression, archivage, statut « complet »', () => {
    it('supprime un trajet sans réservation, refuse avec une réservation active', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const free = await makeTrip(s, driver);
      expect(await s.lifecycle.remove(driver.id, free.id)).toEqual({ deleted: true, archived: false });
      expect(await s.prisma.trip.count({ where: { id: free.id } })).toBe(0);

      const booked = await makeTrip(s, driver);
      await s.bookings.create(pax.id, { tripId: booked.id });
      await expect(s.lifecycle.remove(driver.id, booked.id)).rejects.toThrow('réservations sont en cours');
      expect(await s.prisma.trip.count({ where: { id: booked.id } })).toBe(1);
    });

    it('archive au lieu d’effacer quand il ne reste que des réservations terminées', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await makeTrip(s, driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.cancel(pax.id, b.id);
      expect(await s.lifecycle.remove(driver.id, trip.id)).toEqual({ deleted: true, archived: true });
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).status).toBe('ARCHIVED');
      expect(await ids(pax.id)).not.toContain(trip.id);
    });

    it('ne supprime ni un trajet terminé ni un trajet en cours', async () => {
      const { driver, trip } = await completedBooking(s, fx);
      await expect(s.lifecycle.remove(driver.id, trip.id)).rejects.toThrow('brouillon ou un trajet publié');
    });

    it('archive à la main un trajet terminé, refuse un trajet futur', async () => {
      const { driver, trip, pax } = await completedBooking(s, fx);
      const future = await makeTrip(s, driver);
      await expect(s.lifecycle.archive(driver.id, future.id)).rejects.toBeInstanceOf(ConflictException);
      expect(await s.lifecycle.archive(driver.id, trip.id)).toEqual({ archived: true });
      const row = await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } });
      expect(row.status).toBe('ARCHIVED');
      expect(row.archivedAt).not.toBeNull();
      await expect(s.trips.detail(trip.id, pax.id)).rejects.toBeInstanceOf(NotFoundException);
      // Absent de « mes trajets » par défaut, présent avec le filtre de statut.
      expect((await s.lifecycle.list(driver.id, {})).items.map((t) => t.id)).not.toContain(trip.id);
      expect((await s.lifecycle.list(driver.id, { status: 'ARCHIVED' })).items.map((t) => t.id)).toContain(trip.id);
    });

    it('archivage automatique : seulement au-delà du délai configurable', async () => {
      const driver = await fx.user({ driver: true });
      const old = await makeTrip(s, driver);
      const recent = await makeTrip(s, driver);
      const cancelledOld = await makeTrip(s, driver);
      const day = 86_400_000;
      await s.prisma.trip.update({ where: { id: old.id }, data: { status: 'COMPLETED', departureAt: new Date(Date.now() - 40 * day) } });
      await s.prisma.trip.update({ where: { id: recent.id }, data: { status: 'COMPLETED', departureAt: new Date(Date.now() - 10 * day) } });
      await s.prisma.trip.update({ where: { id: cancelledOld.id }, data: { status: 'CANCELLED', departureAt: new Date(Date.now() - 31 * day) } });

      expect(await s.lifecycle.autoArchive()).toBeGreaterThanOrEqual(2);
      const status = async (id: string) => (await s.prisma.trip.findUniqueOrThrow({ where: { id } })).status;
      expect(await status(old.id)).toBe('ARCHIVED');
      expect(await status(cancelledOld.id)).toBe('ARCHIVED');
      expect(await status(recent.id)).toBe('COMPLETED');

      await s.settings.set('trips.archiveAfterDays', 5); // délai configurable
      await s.lifecycle.autoArchive();
      expect(await status(recent.id)).toBe('ARCHIVED');
      await s.settings.set('trips.archiveAfterDays', 30);
    });

    it('expose « complet » et empêche la surréservation', async () => {
      const driver = await fx.user({ driver: true });
      const [a, b] = [await fx.user(), await fx.user()];
      const trip = await makeTrip(s, driver, { seats: 1 });
      expect((await s.lifecycle.availableSeats(trip.id, a.id)).full).toBe(false);
      const ba = await s.bookings.create(a.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, ba.id);

      const seats = await s.lifecycle.availableSeats(trip.id, b.id);
      expect(seats).toMatchObject({ seatsAvailable: 0, full: true, bookable: false });
      expect((await s.trips.detail(trip.id, b.id)).full).toBe(true);
      expect(await ids(b.id)).not.toContain(trip.id);
      expect((await s.lifecycle.list(driver.id, {})).items.find((t) => t.id === trip.id)?.full).toBe(true);
    });

    it('filtre « mes trajets » et l’historique par portée, statut et dates, avec pagination bornée', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const upcoming = await makeTrip(s, driver, { hours: 20 });
      const { trip: done } = await completedBooking(s, fx, { driver });
      const b = await s.bookings.create(pax.id, { tripId: upcoming.id });
      await s.bookings.accept(driver.id, b.id);

      const past = await s.lifecycle.history(driver.id, { scope: 'past' });
      expect(past.items.map((t) => t.id)).toContain(done.id);
      expect(past.items.map((t) => t.id)).not.toContain(upcoming.id);
      const coming = await s.lifecycle.history(driver.id, { scope: 'upcoming' });
      const row = coming.items.find((t) => t.id === upcoming.id)!;
      expect(row).toMatchObject({ passengerCount: 1, seatsBooked: 1, phase: 'UPCOMING' });
      expect((await s.lifecycle.history(driver.id, { status: 'COMPLETED' })).items.every((t) => t.status === 'COMPLETED')).toBe(true);
      expect((await s.lifecycle.history(driver.id, { from: hours(10), to: hours(30) })).items.map((t) => t.id)).toEqual([upcoming.id]);
      expect((await s.lifecycle.history(driver.id, { take: 9999 })).take).toBe(50);
      expect((await s.lifecycle.history(driver.id, { take: 1 })).items).toHaveLength(1);
      // Les brouillons n'apparaissent pas dans l'historique.
      const draft = await makeTrip(s, driver, { draft: true });
      expect((await s.lifecycle.history(driver.id, {})).items.map((t) => t.id)).not.toContain(draft.id);
    });
  });

  describe('recherche étendue', () => {
    it('applique prix, véhicule, identité vérifiée, arrivée et tri', async () => {
      const cheap = await fx.user({ driver: true });
      const mid = await fx.user({ driver: true });
      const dear = await fx.user({ driver: true });
      const pax = await fx.user();
      await s.prisma.vehicle.update({ where: { id: mid.vehicleId }, data: { brand: 'Honda', color: 'Noir' } });
      await s.prisma.user.update({ where: { id: dear.id }, data: { identityStatus: 'VERIFIED' } });
      const t1 = await makeTrip(s, cheap, { fare: 800, hours: 2.5 });
      const t2 = await makeTrip(s, mid, { fare: 1500, hours: 3 });
      const t3 = await makeTrip(s, dear, { fare: 3000, hours: 3.5 });
      const mine = new Set([t1.id, t2.id, t3.id]);
      const only = async (extra: Record<string, unknown>) => (await ids(pax.id, extra)).filter((id) => mine.has(id));

      expect(await only({})).toHaveLength(3);
      expect(await only({ minFareXof: 1000, maxFareXof: 2000 })).toEqual([t2.id]);
      expect(await only({ maxFareXof: 1000 })).toEqual([t1.id]);
      expect(await only({ vehicleBrand: 'honda' })).toEqual([t2.id]);
      expect(await only({ vehicleColor: 'NOIR' })).toEqual([t2.id]);
      expect(await only({ verifiedOnly: true })).toEqual([t3.id]);
      expect(await only({ sort: 'price' })).toEqual([t1.id, t2.id, t3.id]);
      expect(await only({ sort: 'time' })).toEqual([t1.id, t2.id, t3.id]);
      // Arrivée estimée : Cotonou → Porto-Novo ≈ 30 km, soit environ 1 h à 30 km/h.
      expect(await only({ arriveBefore: hours(3.6) })).toEqual([t1.id]);
      expect(await only({ arriveBefore: hours(1) })).toEqual([]);
    });

    it('affiche prix par passager et total, filtre les plages horaires et les rayons', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await makeTrip(s, driver, { fare: 1200, seats: 3, hours: 4 });
      const hit = (await search(pax.id, { seats: 2 }, hours(4))).results.find((r) => r.tripId === trip.id)!;
      expect(hit).toMatchObject({ farePerPassengerXof: 1200, totalFareXof: 2400, seatsRequested: 2 });

      // Plage horaire explicite hors du départ : exclu.
      expect(await ids(pax.id, { windowMin: 20 }, hours(8))).not.toContain(trip.id);
      // Un point de départ à environ 1,2 km de l'itinéraire : refusé avec un rayon de 500 m, accepté avec 2 km.
      const far = { originLat: COTONOU.lat + 0.011, originLng: COTONOU.lng };
      expect(await ids(pax.id, { ...far, originRadiusM: 500, maxWalkM: 500 }, hours(4))).not.toContain(trip.id);
      expect(await ids(pax.id, { ...far, originRadiusM: 2000, destRadiusM: 500, maxWalkM: 2000 }, hours(4))).toContain(trip.id);
    });

    it('filtre sur la note minimale du conducteur (sans avis exclu) et déprioritise les très mal notés', async () => {
      const good = await fx.user({ driver: true });
      const bad = await fx.user({ driver: true });
      const fresh = await fx.user({ driver: true });
      const pax = await fx.user();
      await fakeReviews(s, fx, good, [5, 5, 4, 5, 5]);
      await fakeReviews(s, fx, bad, [1, 2, 2, 3, 2]);
      const tg = await makeTrip(s, good, { hours: 3 });
      const tb = await makeTrip(s, bad, { hours: 3 });
      const tf = await makeTrip(s, fresh, { hours: 3 });
      const mine = new Set([tg.id, tb.id, tf.id]);
      const pick = async (extra?: Record<string, unknown>) => (await search(pax.id, extra)).results.filter((r) => mine.has(r.tripId));

      expect((await pick({ minRating: 4 })).map((r) => r.tripId)).toEqual([tg.id]);
      expect((await pick({ minRating: 1 })).map((r) => r.tripId).sort()).toEqual([tg.id, tb.id].sort());

      const all = await pick();
      const bad1 = all.find((r) => r.tripId === tb.id)!;
      const good1 = all.find((r) => r.tripId === tg.id)!;
      expect(bad1.score).toBeLessThan(good1.score);
      expect(bad1.factors.some((f) => f.code === 'reputation')).toBe(true);
      expect(good1.driver).toMatchObject({ rating: expect.closeTo(4.8, 1), ratingCount: 5 });
      expect(all[all.length - 1].tripId).toBe(tb.id);

      // Seuils configurables : avec un minimum de 10 avis, plus de pénalité.
      await s.settings.set('reviews.minCountForRanking', 10);
      expect((await pick()).find((r) => r.tripId === tb.id)!.factors.some((f) => f.code === 'reputation')).toBe(false);
      await s.settings.set('reviews.minCountForRanking', 5);
    });

    it('applique la durée de visibilité configurable avant le départ', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const later = await makeTrip(s, driver, { hours: 72 });
      expect(await ids(pax.id, { windowMin: 30 }, hours(72))).toContain(later.id);
      await s.settings.set('trips.searchVisibleDaysBefore', 1);
      expect(await ids(pax.id, { windowMin: 30 }, hours(72))).not.toContain(later.id);
      await s.settings.set('trips.searchVisibleDaysBefore', 30);
    });

    it('ne montre jamais brouillons, archivés, annulés, ni ses propres trajets', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const draft = await makeTrip(s, driver, { draft: true });
      const archived = await makeTrip(s, driver);
      const cancelled = await makeTrip(s, driver);
      const visible = await makeTrip(s, driver);
      await s.prisma.trip.update({ where: { id: archived.id }, data: { status: 'ARCHIVED' } });
      await s.trips.cancel(driver.id, cancelled.id);
      const found = await ids(pax.id);
      expect(found).toContain(visible.id);
      for (const t of [draft, archived, cancelled]) expect(found).not.toContain(t.id);
      expect(await ids(driver.id)).not.toContain(visible.id);
    });
  });

  describe('recherches sauvegardées et alertes', () => {
    const dto = (extra: object = {}) => ({ name: 'Domicile-travail', origin: COTONOU, destination: PORTO_NOVO, departAt: hours(40), seats: 1, ...extra }) as never;

    it('crée, liste, supprime (soi-même seulement) et limite le nombre', async () => {
      const pax = await fx.user();
      const other = await fx.user();
      const a = await s.saved.create(pax.id, dto());
      expect(a.name).toBe('Domicile-travail');
      expect((await s.saved.list(pax.id)).map((x) => x.id)).toEqual([a.id]);
      expect(await s.saved.list(other.id)).toEqual([]);
      await expect(s.saved.remove(other.id, a.id)).rejects.toBeInstanceOf(NotFoundException);
      await s.saved.remove(pax.id, a.id);
      expect(await s.saved.list(pax.id)).toEqual([]);

      await s.settings.set('search.maxSaved', 2);
      await s.saved.create(pax.id, dto());
      await s.saved.create(pax.id, dto());
      await expect(s.saved.create(pax.id, dto())).rejects.toThrow('2 recherches sauvegardées au maximum');
      await s.settings.set('search.maxSaved', 20);
    });

    it('prévient une seule fois par nouveau trajet compatible, sans désactiver la recherche', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const saved = await s.saved.create(pax.id, dto({ filters: { maxFareXof: 2000 } }));
      const alerts = () => s.prisma.notification.count({ where: { userId: pax.id, type: 'ALERT_TRIP_AVAILABLE', channel: 'PUSH' } });

      await s.alerts.run();
      expect(await alerts()).toBe(0);

      const t1 = await makeTrip(s, driver, { hours: 40, fare: 1000 });
      await makeTrip(s, driver, { hours: 40.2, fare: 5000 }); // hors filtre de prix
      await s.alerts.run();
      expect(await alerts()).toBe(1);
      await s.alerts.run(); // deuxième passage : rien de nouveau
      expect(await alerts()).toBe(1);

      const t2 = await makeTrip(s, driver, { hours: 40.4, fare: 1100 });
      await s.alerts.run();
      expect(await alerts()).toBe(2);
      const keys = (await s.prisma.notification.findMany({ where: { userId: pax.id }, select: { dedupeKey: true } })).map((n) => n.dedupeKey);
      expect(keys).toEqual(expect.arrayContaining([`alert:${saved.id}:${t1.id}`, `alert:${saved.id}:${t2.id}`]));
      expect((await s.saved.list(pax.id)).map((x) => x.id)).toContain(saved.id); // toujours active
    });

    it('désactive une recherche datée dont la date est passée, et respecte alerts=false', async () => {
      const pax = await fx.user();
      const stale = await s.saved.create(pax.id, dto());
      await s.prisma.savedSearch.update({ where: { id: stale.id }, data: { criteria: { ...(stale.criteria as object), departAt: new Date(Date.now() - 3_600_000).toISOString() } } });
      const quiet = await s.saved.create(pax.id, dto({ alerts: false }));
      const driver = await fx.user({ driver: true });
      await makeTrip(s, driver, { hours: 40 });
      await s.alerts.run();
      expect((await s.saved.list(pax.id)).map((x) => x.id)).toEqual([quiet.id]);
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'ALERT_TRIP_AVAILABLE' } })).toBe(0);
    });
  });

  describe('suggestions de lieux', () => {
    it('propose points de rendez-vous et lieux fréquents, sans interpréter les jokers', async () => {
      const driver = await fx.user({ driver: true });
      const tag = `Zzq${Date.now() % 100000}`;
      await makeTrip(s, driver, { originLabel: `${tag} Carrefour` });
      await makeTrip(s, driver, { originLabel: `${tag} Carrefour` });
      await makeTrip(s, driver, { originLabel: `${tag} Carrefour` });
      await makeTrip(s, driver, { originLabel: `${tag} Chez Moi` });
      await s.prisma.$executeRawUnsafe(
        `INSERT INTO "MeetingPoint" ("id","name","zone","point","approved") VALUES ('${randomUUID()}', '${tag} Gare', 'Cotonou', ST_SetSRID(ST_MakePoint(2.39, 6.37), 4326)::geography, true)`,
      );
      try {
        const out = await s.suggestions.suggest(tag);
        expect(out[0]).toMatchObject({ kind: 'MEETING_POINT', label: `${tag} Gare` });
        expect(out.find((x) => x.kind === 'FREQUENT')).toMatchObject({ label: `${tag} Carrefour`, trips: 3 });
        // Un libellé qui n'apparaît que dans peu de trajets (d'un seul conducteur) n'est jamais exposé.
        expect(out.some((x) => x.label === `${tag} Chez Moi`)).toBe(false);
        expect(out.length).toBeLessThanOrEqual(10);

        expect(await s.suggestions.suggest('%')).toEqual([]); // trop court
        expect(await s.suggestions.suggest('%%')).toEqual([]); // le joker n'est pas un motif
        expect(await s.suggestions.suggest(undefined)).toEqual([]);
        expect(await s.suggestions.suggest('x'.repeat(200))).toEqual([]);
      } finally {
        await s.prisma.$executeRawUnsafe(`DELETE FROM "MeetingPoint" WHERE name = '${tag} Gare'`);
      }
    });
  });
});
