/** Routes HTTP de la publication, de la recherche, des évaluations et des réservations (ordre des routes, validation, droits). */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ??= 'a'.repeat(32);
process.env.JWT_REFRESH_SECRET ??= 'b'.repeat(32);
process.env.JOBS_ENABLED = 'false';

import { AppModule } from '../src/app.module';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, completedBooking, hours } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Routes HTTP : publication, recherche, évaluations, réservations', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const s = buildTripServices();
  const fx = new Fixture(s);
  const api = () => request(app.getHttpServer());
  jest.setTimeout(120_000);

  async function auth(userId: string) {
    const session = await s.prisma.authSession.create({ data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000) } });
    return `Bearer ${await jwt.signAsync({ sub: userId, sid: session.id })}`;
  }

  beforeAll(async () => {
    await s.prisma.$connect();
    await s.settings.set('payments.enabled', false);
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
    await s.prisma.setting.deleteMany({ where: { key: 'payments.enabled' } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const body = (driver: { vehicleId: string }, extra: object = {}) => ({
    originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
    departureAt: hours(5).toISOString(), seats: 3, vehicleId: driver.vehicleId, preexistingDeclared: true, ...extra,
  });

  it('brouillon, publication, modification (PUT), liste, historique, places, suppression', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const d = await auth(driver.id);
    const p = await auth(pax.id);

    const draft = (await api().post('/api/v1/trips').set('Authorization', d).send(body(driver, { draft: true, preferences: { music: 'LOW', smoking: false }, waypoints: [{ label: 'Calavi', lat: 6.45, lng: 2.35 }] })).expect(201)).body;
    expect(draft).toMatchObject({ status: 'DRAFT', full: false, preferences: { music: 'LOW', smoking: false } });
    await api().get(`/api/v1/trips/${draft.id}`).set('Authorization', p).expect(404);
    await api().get(`/api/v1/trips/${draft.id}/available-seats`).set('Authorization', p).expect(404);

    const put = await api().put(`/api/v1/trips/${draft.id}`).set('Authorization', d).send({ notes: 'Climatisé', preferences: { pets: true } }).expect(200);
    expect(put.body).toMatchObject({ notes: 'Climatisé', preferences: { pets: true } });

    await api().post(`/api/v1/trips/${draft.id}/publish`).set('Authorization', p).expect(404);
    const pub = await api().post(`/api/v1/trips/${draft.id}/publish`).set('Authorization', d).expect(200);
    expect(pub.body.status).toBe('SCHEDULED');
    await api().post(`/api/v1/trips/${draft.id}/publish`).set('Authorization', d).expect(409);

    const seats = await api().get(`/api/v1/trips/${draft.id}/available-seats`).set('Authorization', p).expect(200);
    expect(seats.body).toMatchObject({ seatsAvailable: 3, full: false, bookable: true });
    expect(seats.headers['cache-control']).toContain('max-age');

    const list = await api().get('/api/v1/trips').set('Authorization', d).query({ scope: 'upcoming' }).expect(200);
    expect(list.body.items.map((t: any) => t.id)).toContain(draft.id);
    expect((await api().get('/api/v1/trips/history').set('Authorization', d).query({ take: 5 }).expect(200)).body.items[0]).toMatchObject({ passengerCount: 0 });
    await api().get('/api/v1/trips').set('Authorization', d).query({ take: 500 }).expect(400); // pagination bornée
    await api().get('/api/v1/trips/mine').set('Authorization', d).expect(200); // ancienne route intacte

    await api().delete(`/api/v1/trips/${draft.id}`).set('Authorization', p).expect(404);
    await api().delete(`/api/v1/trips/${draft.id}`).set('Authorization', d).expect(200);
    await api().get(`/api/v1/trips/${draft.id}`).set('Authorization', d).expect(404);
  });

  it('refuse les préférences hors liste et les champs inconnus', async () => {
    const driver = await fx.user({ driver: true });
    const d = await auth(driver.id);
    await api().post('/api/v1/trips').set('Authorization', d).send(body(driver, { preferences: { music: 'LOUD' } })).expect(400);
    await api().post('/api/v1/trips').set('Authorization', d).send(body(driver, { preferences: { religion: 'x' } })).expect(400);
    await api().post('/api/v1/trips').set('Authorization', d).send(body(driver, { waypoints: Array.from({ length: 6 }, () => ({ label: 'x', lat: 6.4, lng: 2.4 })) })).expect(400);
  });

  it('recherche étendue, recherches sauvegardées et suggestions (routes statiques avant « :id »)', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const d = await auth(driver.id);
    const p = await auth(pax.id);
    const trip = (await api().post('/api/v1/trips').set('Authorization', d).send(body(driver, { departureAt: hours(50).toISOString(), fareXof: 1500, seats: 3 })).expect(201)).body;

    const query = { originLat: COTONOU.lat, originLng: COTONOU.lng, destLat: PORTO_NOVO.lat, destLng: PORTO_NOVO.lng, seats: 2 };
    const res = await api().get('/api/v1/trips/search').set('Authorization', p)
      .query({ ...query, departFrom: hours(49).toISOString(), departTo: hours(51).toISOString(), maxFareXof: 2000, verifiedOnly: 'false', sort: 'price' }).expect(200);
    expect(res.body.results.find((r: any) => r.tripId === trip.id)).toMatchObject({ farePerPassengerXof: 1500, totalFareXof: 3000 });
    const verified = await api().get('/api/v1/trips/search').set('Authorization', p).query({ ...query, departAt: hours(50).toISOString(), verifiedOnly: 'true' }).expect(200);
    expect(verified.body.results.map((r: any) => r.tripId)).not.toContain(trip.id);

    await api().get('/api/v1/trips/search').set('Authorization', p).query(query).expect(400); // heure manquante
    await api().get('/api/v1/trips/search').set('Authorization', p).query({ ...query, departFrom: hours(51).toISOString(), departTo: hours(49).toISOString() }).expect(400);
    await api().get('/api/v1/trips/search').set('Authorization', p).query({ ...query, departAt: hours(50).toISOString(), minFareXof: 3000, maxFareXof: 100 }).expect(400);
    await api().get('/api/v1/trips/search').set('Authorization', p).query({ ...query, departAt: hours(50).toISOString(), sort: 'chaos' }).expect(400);

    const saved = (await api().post('/api/v1/trips/search/saved').set('Authorization', p)
      .send({ name: 'Mon trajet', origin: COTONOU, destination: PORTO_NOVO, departAt: hours(50).toISOString(), filters: { maxFareXof: 2000 } }).expect(201)).body;
    expect((await api().get('/api/v1/trips/search/saved').set('Authorization', p).expect(200)).body.map((x: any) => x.id)).toEqual([saved.id]);
    await api().delete(`/api/v1/trips/search/saved/${saved.id}`).set('Authorization', d).expect(404);
    await api().delete(`/api/v1/trips/search/saved/${saved.id}`).set('Authorization', p).expect(204);

    const sugg = await api().get('/api/v1/trips/search/suggestions').set('Authorization', p).query({ q: 'Cotonou' }).expect(200);
    expect(sugg.body.some((x: any) => x.label === 'Cotonou')).toBe(true);
    expect((await api().get('/api/v1/trips/search/suggestions').set('Authorization', p).query({ q: 'c' }).expect(200)).body).toEqual([]);
    await api().get('/api/v1/trips/search').expect(401);
  });

  it('évaluations : dépôt par trajet, liste, résumé, contestation, suppression réservée à la modération', async () => {
    const { driver, pax, trip } = await completedBooking(s, fx);
    const d = await auth(driver.id);
    const p = await auth(pax.id);
    const stranger = await auth((await fx.user()).id);
    const admin = await auth((await fx.admin('MODERATION')).id);
    const support = await auth((await fx.admin('SUPPORT')).id);

    await api().post(`/api/v1/trips/${trip.id}/ratings`).set('Authorization', stranger).send({ rating: 5 }).expect(404);
    await api().post(`/api/v1/trips/${trip.id}/ratings`).set('Authorization', p).send({ rating: 6 }).expect(400);
    const review = (await api().post(`/api/v1/trips/${trip.id}/ratings`).set('Authorization', p)
      .send({ rating: 2, punctuality: 2, commitment: 3, tripQuality: 2, comment: 'Retard important' }).expect(201)).body;
    await api().post(`/api/v1/trips/${trip.id}/ratings`).set('Authorization', p).send({ rating: 2 }).expect(409);

    const list = await api().get(`/api/v1/users/${driver.id}/ratings`).set('Authorization', p).query({ take: 10 }).expect(200);
    expect(list.body).toMatchObject({ total: 1, items: [{ rating: 2, commitment: 3, comment: null }] }); // commentaire non modéré
    const summary = await api().get(`/api/v1/users/${driver.id}/rating-summary`).set('Authorization', p).expect(200);
    expect(summary.body).toMatchObject({ average: 2, count: 1, distribution: { 2: 1 } });

    await api().post(`/api/v1/ratings/${review.id}/dispute`).set('Authorization', p).send({ reason: 'Je conteste ce commentaire' }).expect(404); // pas la personne évaluée
    await api().post(`/api/v1/ratings/${review.id}/dispute`).set('Authorization', d).send({ reason: 'x' }).expect(400);
    await api().post(`/api/v1/ratings/${review.id}/dispute`).set('Authorization', d).send({ reason: 'Je conteste ce commentaire' }).expect(200);
    await api().post(`/api/v1/ratings/${review.id}/dispute`).set('Authorization', d).send({ reason: 'Encore une fois' }).expect(409);

    await api().delete(`/api/v1/ratings/${review.id}`).set('Authorization', d).send({ reason: 'Avis abusif et injurieux' }).expect(403);
    await api().delete(`/api/v1/ratings/${review.id}`).set('Authorization', support).send({ reason: 'Avis abusif et injurieux' }).expect(403);
    await api().delete(`/api/v1/ratings/${review.id}`).set('Authorization', admin).send({}).expect(400); // motif obligatoire
    await api().delete(`/api/v1/ratings/${review.id}`).set('Authorization', admin).send({ reason: 'Avis abusif et injurieux' }).expect(200);
    expect((await api().get(`/api/v1/users/${driver.id}/rating-summary`).set('Authorization', p).expect(200)).body).toMatchObject({ average: null, count: 0 });
    expect((await api().get('/api/v1/me').set('Authorization', d).expect(200)).body).toMatchObject({ rating: null, ratingCount: 0 });
  });

  it('réservations : alias, historique, détail, modification du nombre de places', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const d = await auth(driver.id);
    const p = await auth(pax.id);
    const trip = (await api().post('/api/v1/trips').set('Authorization', d).send(body(driver, { fareXof: 1000, seats: 4, departureAt: hours(8).toISOString() })).expect(201)).body;
    const booking = (await api().post('/api/v1/bookings').set('Authorization', p).send({ tripId: trip.id }).expect(201)).body;
    await api().post(`/api/v1/bookings/${booking.id}/accept`).set('Authorization', d).expect(200);

    expect((await api().get('/api/v1/reservations').set('Authorization', p).expect(200)).body.map((b: any) => b.id)).toEqual([booking.id]);
    expect((await api().get('/api/v1/bookings/mine').set('Authorization', p).expect(200)).body).toHaveLength(1); // ancienne route intacte
    const hist = await api().get('/api/v1/reservations/history').set('Authorization', p).query({ status: 'ACCEPTED' }).expect(200);
    expect(hist.body.items[0]).toMatchObject({ id: booking.id, phase: 'UPCOMING', driver: { id: driver.id } });
    await api().get('/api/v1/reservations/history').set('Authorization', p).query({ take: 999 }).expect(400);
    await api().get(`/api/v1/reservations/${booking.id}`).set('Authorization', p).expect(200);
    await api().get(`/api/v1/reservations/${booking.id}`).set('Authorization', await auth((await fx.user()).id)).expect(404);

    await api().put(`/api/v1/reservations/${booking.id}`).set('Authorization', p).send({ seats: 0 }).expect(400);
    const up = await api().put(`/api/v1/reservations/${booking.id}`).set('Authorization', p).send({ seats: 3 }).expect(200);
    expect(up.body).toMatchObject({ changed: true, booking: { seats: 3 }, paymentAdjustment: { deltaXof: 2000 } });
    expect((await api().get(`/api/v1/trips/${trip.id}/available-seats`).set('Authorization', p).expect(200)).body.seatsAvailable).toBe(1);
    await api().put(`/api/v1/reservations/${booking.id}`).set('Authorization', d).send({ seats: 1 }).expect(404);
    await api().post(`/api/v1/reservations/${booking.id}/cancel`).set('Authorization', p).expect(200);
    expect((await api().get(`/api/v1/trips/${trip.id}/available-seats`).set('Authorization', p).expect(200)).body.seatsAvailable).toBe(4);
  });
});
