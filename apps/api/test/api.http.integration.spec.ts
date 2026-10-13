/** Parcours complet par HTTP (validation, conversions de types, droits) : vraie application, vraie base. */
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
import { Fixture, buildServices, COTONOU, PORTO_NOVO } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Parcours HTTP (PostGIS)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const s = buildServices();
  const fx = new Fixture(s);
  const api = () => request(app.getHttpServer());

  async function auth(userId: string) {
    const session = await s.prisma.authSession.create({ data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000) } });
    return `Bearer ${await jwt.signAsync({ sub: userId, sid: session.id })}`;
  }

  beforeAll(async () => {
    await s.prisma.$connect();
    app = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    jwt = app.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  it('parcours complet : publier, rechercher, réserver, accepter, discuter, rouler, évaluer', async () => {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const dAuth = await auth(driver.id);
    const pAuth = await auth(pax.id);
    const departureAt = new Date(Date.now() + 3 * 3_600_000);

    // Le conducteur publie
    const trip = (
      await api()
        .post('/api/v1/trips')
        .set('Authorization', dAuth)
        .send({
          originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
          departureAt: departureAt.toISOString(), seats: 2, vehicleId: driver.vehicleId, preexistingDeclared: true,
        })
        .expect(201)
    ).body;
    expect(trip.seatsAvailable).toBe(2);

    // Le passager cherche (paramètres de requête : chaînes converties en nombres et en date)
    const search = await api()
      .get('/api/v1/search/trips')
      .set('Authorization', pAuth)
      .query({ originLat: 6.3735, originLng: 2.3955, destLat: PORTO_NOVO.lat, destLng: PORTO_NOVO.lng, departAt: departureAt.toISOString(), seats: 1 })
      .expect(200);
    const hit = search.body.results.find((r: any) => r.tripId === trip.id);
    expect(hit.score).toBeGreaterThan(70);

    // Il réserve, le conducteur accepte
    const booking = (await api().post('/api/v1/bookings').set('Authorization', pAuth).send({ tripId: trip.id, seats: 1 }).expect(201)).body;
    // Le prix recommandé est supérieur à 0 : la demande attend le paiement et le conducteur ne la voit pas encore.
    expect(booking.status).toBe('AWAITING_PAYMENT');
    expect((await api().get(`/api/v1/trips/${trip.id}/bookings`).set('Authorization', dAuth).expect(200)).body).toHaveLength(0);
    expect(trip.pricing).toMatchObject({ priceXof: trip.fareXof, paymentRequired: true });
    const paid = await api()
      .post('/api/v1/payments/process')
      .set('Authorization', pAuth)
      .set('Idempotency-Key', `journey-${booking.id}`)
      .send({ bookingId: booking.id, method: 'MTN_MOMO', phone: '+22997000001' })
      .expect(201);
    expect(paid.body).toMatchObject({ status: 'HELD', bookingStatus: 'PENDING' });
    expect((await api().get(`/api/v1/trips/${trip.id}/bookings`).set('Authorization', dAuth).expect(200)).body).toHaveLength(1);
    await api().get(`/api/v1/trips/${trip.id}/bookings`).set('Authorization', pAuth).expect(404); // pas le conducteur
    await api().post(`/api/v1/bookings/${booking.id}/accept`).set('Authorization', pAuth).expect(404);
    await api().post(`/api/v1/bookings/${booking.id}/accept`).set('Authorization', dAuth).expect(200);

    // Ils échangent
    await api().post(`/api/v1/bookings/${booking.id}/messages`).set('Authorization', pAuth).send({ body: 'Bonjour !' }).expect(201);
    await api().post(`/api/v1/bookings/${booking.id}/messages`).set('Authorization', dAuth).send({ predefinedKey: 'ON_MY_WAY' }).expect(201);
    const history = await api().get(`/api/v1/bookings/${booking.id}/messages`).query({ limit: 10 }).set('Authorization', dAuth).expect(200);
    expect(history.body).toHaveLength(2);
    const older = await api()
      .get(`/api/v1/bookings/${booking.id}/messages`)
      .query({ before: new Date(Date.now() + 1000).toISOString(), limit: 1 })
      .set('Authorization', pAuth)
      .expect(200);
    expect(older.body).toHaveLength(1);
    expect(JSON.stringify(history.body)).not.toContain('phone');

    // Un tiers n'a aucun accès
    const stranger = await fx.user();
    const sAuth = await auth(stranger.id);
    await api().get(`/api/v1/bookings/${booking.id}/messages`).set('Authorization', sAuth).expect(404);
    await api().post(`/api/v1/bookings/${booking.id}/messages`).set('Authorization', sAuth).send({ body: 'x' }).expect(404);

    // Le détail masque la plaque et floute la position pour un tiers, pas pour le passager accepté
    const asStranger = (await api().get(`/api/v1/trips/${trip.id}`).set('Authorization', sAuth).expect(200)).body;
    expect(asStranger.vehicle.plate).toBeUndefined();
    const asPassenger = (await api().get(`/api/v1/trips/${trip.id}`).set('Authorization', pAuth).expect(200)).body;
    expect(asPassenger.vehicle.plate).toBeDefined();

    // Le trajet se déroule (l'horloge réelle limite le démarrage : trop tôt → 400)
    await api().post(`/api/v1/trips/${trip.id}/start`).set('Authorization', dAuth).expect(400);
    await s.prisma.trip.update({ where: { id: trip.id }, data: { departureAt: new Date(Date.now() + 5 * 60_000) } });
    await api().post(`/api/v1/trips/${trip.id}/start`).set('Authorization', dAuth).expect(200);
    await api().post(`/api/v1/trips/${trip.id}/complete`).set('Authorization', dAuth).expect(200);

    // Évaluation puis réputation publique
    await api().post(`/api/v1/bookings/${booking.id}/review`).set('Authorization', pAuth).send({ rating: 5, punctuality: 5, driving: 4, comment: 'Parfait' }).expect(201);
    await api().post(`/api/v1/bookings/${booking.id}/review`).set('Authorization', pAuth).send({ rating: 1 }).expect(409);
    const rep = (await api().get(`/api/v1/users/${driver.id}/reputation`).set('Authorization', sAuth).expect(200)).body;
    expect(rep.rating).toBe(5);
    expect(rep.comments).toEqual([]); // commentaire en attente de modération
    expect(rep.phone).toBeUndefined();
  });

  it('rejette les entrées invalides avec une erreur 400 claire', async () => {
    const u = await fx.user({ driver: true });
    const a = await auth(u.id);
    await api().post('/api/v1/bookings').set('Authorization', a).send({ tripId: 'pas-un-uuid' }).expect(400);
    await api().post('/api/v1/bookings').set('Authorization', a).send({ tripId: '6f9619ff-8b86-d011-b42d-00c04fc964ff', seats: 9 }).expect(400);
    await api().post('/api/v1/bookings').set('Authorization', a).send({ tripId: '6f9619ff-8b86-d011-b42d-00c04fc964ff', role: 'admin' }).expect(400);
    await api().get('/api/v1/search/trips').set('Authorization', a).query({ originLat: 200 }).expect(400);
    await api()
      .post('/api/v1/trips').set('Authorization', a)
      .send({ originLabel: 'a', destinationLabel: 'b', origin: COTONOU, destination: PORTO_NOVO, departureAt: new Date(Date.now() + 3_600_000), seats: 2, vehicleId: u.vehicleId, preexistingDeclared: false })
      .expect(400); // la déclaration de trajet préexistant est obligatoire
  });

  it('les routes administrateur sont interdites à un utilisateur ordinaire (403)', async () => {
    const u = await fx.user();
    const a = await auth(u.id);
    await api().get('/api/v1/admin/drivers').set('Authorization', a).expect(403);
    await api().get('/api/v1/admin/reviews/pending').set('Authorization', a).expect(403);
    await api().post('/api/v1/admin/meeting-points').set('Authorization', a).send({ name: 'x', zone: 'y', location: COTONOU }).expect(403);
  });
});
