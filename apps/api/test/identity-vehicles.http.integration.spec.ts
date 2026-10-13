/** Identité et véhicules par HTTP : droits par rôle, routes, alias, validation des entrées. */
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
import { StorageService } from '../src/storage/storage.service';
import { Fixture, buildServices } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Identité et véhicules (HTTP)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const s = buildServices();
  const fx = new Fixture(s);
  const api = () => request(app.getHttpServer());
  let seq = 0;

  async function auth(userId: string) {
    const session = await s.prisma.authSession.create({
      data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000), authenticatedAt: new Date() },
    });
    return `Bearer ${await jwt.signAsync({ sub: userId, sid: session.id })}`;
  }

  beforeAll(async () => {
    await s.prisma.$connect();
    app = (
      await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(StorageService)
        .useValue(s.storage)
        .compile()
    ).createNestApplication();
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

  describe('identité', () => {
    async function submitted() {
      const u = await fx.user();
      const storageKey = `identity/${u.id}/http${++seq}.jpg`;
      s.files.add(storageKey);
      const res = await api()
        .post('/api/v1/identity/verify')
        .set('Authorization', await auth(u.id))
        .send({ documentType: 'PASSPORT', storageKey })
        .expect(201);
      return { u, id: res.body.id as string };
    }

    it('dépôt : types de pièce contrôlés, un seul dossier à la fois', async () => {
      const u = await fx.user();
      const token = await auth(u.id);
      const storageKey = `identity/${u.id}/http-a.jpg`;
      s.files.add(storageKey);
      await api().post('/api/v1/identity/verify').set('Authorization', token).send({ documentType: 'DRIVING_LICENSE', storageKey }).expect(400);
      await api().post('/api/v1/identity/verify').set('Authorization', token).send({ documentType: 'ID_CARD', storageKey, extra: 1 }).expect(400);
      await api().post('/api/v1/identity/verify').set('Authorization', token).send({ documentType: 'ID_CARD', storageKey }).expect(201);
      const again = `identity/${u.id}/http-b.jpg`;
      s.files.add(again);
      await api().post('/api/v1/identity/verify').set('Authorization', token).send({ documentType: 'ID_CARD', storageKey: again }).expect(409);
      await api().post('/api/v1/identity/verify').send({ documentType: 'ID_CARD', storageKey }).expect(401);
    });

    it('URL d’envoi : formats limités', async () => {
      const u = await fx.user();
      const token = await auth(u.id);
      await api().post('/api/v1/identity/upload-url').set('Authorization', token).send({ contentType: 'text/html' }).expect(400);
      const res = await api().post('/api/v1/identity/upload-url').set('Authorization', token).send({ contentType: 'image/png' }).expect(200);
      expect(res.body.key).toMatch(new RegExp(`^identity/${u.id}/`));
    });

    it('le statut détaillé est réservé au propriétaire et aux administrateurs', async () => {
      const { u } = await submitted();
      const stranger = await fx.user();
      const admin = await fx.admin('SUPPORT');
      const path = `/api/v1/users/${u.id}/identity-status`;

      const own = await api().get(path).set('Authorization', await auth(u.id)).expect(200);
      expect(own.body).toMatchObject({ status: 'PENDING', verified: false });
      const adm = await api().get(path).set('Authorization', await auth(admin.id)).expect(200);
      expect(adm.body.status).toBe('PENDING');
      const other = await api().get(path).set('Authorization', await auth(stranger.id)).expect(200);
      expect(other.body).toEqual({ verified: false });
      await api().get('/api/v1/users/pas-un-uuid/identity-status').set('Authorization', await auth(u.id)).expect(400);
      await api().get(path).expect(401);
    });

    it('les routes d’administration exigent le rôle VERIFICATION (ou SUPER_ADMIN)', async () => {
      const { id } = await submitted();
      const user = await auth((await fx.user()).id);
      const moderation = await auth((await fx.admin('MODERATION')).id);
      const verification = await auth((await fx.admin('VERIFICATION')).id);
      const root = await auth((await fx.admin('SUPER_ADMIN')).id);

      for (const [method, path] of [
        ['get', '/api/v1/identity/pending'],
        ['get', `/api/v1/identity/${id}/document-url`],
        ['post', `/api/v1/identity/approve/${id}`],
        ['post', `/api/v1/identity/reject/${id}`],
      ] as const) {
        await api()[method](path).set('Authorization', user).send({ reason: 'x' }).expect(403);
        await api()[method](path).set('Authorization', moderation).send({ reason: 'x' }).expect(403);
        await api()[method](path).send({ reason: 'x' }).expect(401);
      }

      const pending = await api().get('/api/v1/identity/pending?take=5').set('Authorization', verification).expect(200);
      expect(pending.body.length).toBeLessThanOrEqual(5);
      expect(JSON.stringify(pending.body)).not.toContain('storageKey');
      await api().get('/api/v1/identity/pending?take=1000').set('Authorization', verification).expect(400);

      const url = await api().get(`/api/v1/identity/${id}/document-url`).set('Authorization', root).expect(200);
      expect(url.body.expiresInSeconds).toBe(60);

      await api().post(`/api/v1/identity/reject/${id}`).set('Authorization', verification).send({}).expect(400); // motif obligatoire
      await api().post(`/api/v1/identity/reject/${id}`).set('Authorization', verification).send({ reason: 'Photo floue' }).expect(200);
      await api().post(`/api/v1/identity/approve/${id}`).set('Authorization', verification).expect(409);
    });
  });

  describe('véhicules', () => {
    it('crée et liste par /vehicles et par l’alias /drivers/vehicles', async () => {
      const d = await fx.user({ driver: true });
      const token = await auth(d.id);
      const body = { plate: `ht-${Date.now() % 100000}-aa`, brand: 'Kia', model: 'Rio', color: 'Gris', seats: 3 };
      const created = await api().post('/api/v1/vehicles').set('Authorization', token).send(body).expect(201);
      expect(created.body.verification).toBe('PENDING');
      const alias = await api().post('/api/v1/drivers/vehicles').set('Authorization', token).send({ ...body, plate: `hu-${Date.now() % 100000}-aa` }).expect(201);
      const list = await api().get('/api/v1/vehicles').set('Authorization', token).expect(200);
      const viaAlias = await api().get('/api/v1/drivers/vehicles').set('Authorization', token).expect(200);
      expect(list.body.map((v: any) => v.id)).toEqual(expect.arrayContaining([created.body.id, alias.body.id]));
      expect(viaAlias.body).toHaveLength(list.body.length);
      await api().post('/api/v1/vehicles').set('Authorization', token).send({ ...body, seats: 40 }).expect(400);
    });

    it('GET /vehicles/:id masque la plaque aux tiers, GET /verification est privé', async () => {
      const d = await fx.user({ driver: true });
      const stranger = await auth((await fx.user()).id);
      const owner = await auth(d.id);

      const pub = await api().get(`/api/v1/vehicles/${d.vehicleId}`).set('Authorization', stranger).expect(200);
      expect(pub.body.plate).toBeUndefined();
      expect(pub.body.brand).toBe('Toyota');
      const own = await api().get(`/api/v1/vehicles/${d.vehicleId}`).set('Authorization', owner).expect(200);
      expect(own.body.plate).toBeDefined();
      await api().get(`/api/v1/vehicles/${d.vehicleId}/verification`).set('Authorization', owner).expect(200);
      await api().get(`/api/v1/vehicles/${d.vehicleId}/verification`).set('Authorization', stranger).expect(404);
    });

    it('PATCH : plaque immuable après vérification, désactivation possible', async () => {
      const admin = await auth((await fx.admin('VERIFICATION')).id);
      const d = await fx.user({ driver: true });
      const owner = await auth(d.id);
      const key = `vehicles/${d.id}/${d.vehicleId}/h1.jpg`;
      s.files.add(key);
      await api().post(`/api/v1/vehicles/${d.vehicleId}/photos`).set('Authorization', owner).send({ storageKeys: [key] }).expect(201);
      await api().post(`/api/v1/vehicles/${d.vehicleId}/verify`).set('Authorization', admin).send({ decision: 'approve' }).expect(200);

      await api().patch(`/api/v1/vehicles/${d.vehicleId}`).set('Authorization', owner).send({ plate: 'ZZ 0001 ZZ' }).expect(409);
      const off = await api().patch(`/api/v1/vehicles/${d.vehicleId}`).set('Authorization', owner).send({ active: false }).expect(200);
      expect(off.body.active).toBe(false);
      await api().patch(`/api/v1/vehicles/${d.vehicleId}`).set('Authorization', owner).send({ inconnu: 1 }).expect(400);
    });

    it('photos : 1 à 5 clés, types image, un autre conducteur est refusé', async () => {
      const d = await fx.user({ driver: true });
      const other = await auth((await fx.user({ driver: true })).id);
      const owner = await auth(d.id);
      const base = `/api/v1/vehicles/${d.vehicleId}/photos`;

      await api().post(`${base}/upload-url`).set('Authorization', owner).send({ contentType: 'application/pdf' }).expect(400);
      const up = await api().post(`${base}/upload-url`).set('Authorization', owner).send({ contentType: 'image/jpeg' }).expect(200);
      expect(up.body.key).toMatch(new RegExp(`^vehicles/${d.id}/${d.vehicleId}/`));
      await api().post(base).set('Authorization', owner).send({ storageKeys: [] }).expect(400);
      await api().post(base).set('Authorization', owner).send({ storageKeys: Array.from({ length: 6 }, (_, i) => `k${i}`) }).expect(400);
      await api().post(base).set('Authorization', other).send({ storageKeys: [up.body.key] }).expect(404);

      s.files.add(up.body.key);
      const added = await api().post(base).set('Authorization', owner).send({ storageKeys: [up.body.key] }).expect(201);
      await api().delete(`${base}/${added.body[0].id}`).set('Authorization', other).expect(404);
      await api().delete(`${base}/${added.body[0].id}`).set('Authorization', owner).expect(204);
    });

    it('administration : file d’attente et vérification réservées au rôle VERIFICATION', async () => {
      const d = await fx.user({ driver: true });
      const user = await auth(d.id);
      const moderation = await auth((await fx.admin('MODERATION')).id);
      const verification = await auth((await fx.admin('VERIFICATION')).id);

      await api().get('/api/v1/admin/vehicles/pending').set('Authorization', user).expect(403);
      await api().get('/api/v1/admin/vehicles/pending').set('Authorization', moderation).expect(403);
      await api().get('/api/v1/admin/vehicles/pending').expect(401);
      await api().post(`/api/v1/vehicles/${d.vehicleId}/verify`).set('Authorization', user).send({ decision: 'approve' }).expect(403);

      await api().get('/api/v1/admin/vehicles/pending?take=5').set('Authorization', verification).expect(200);
      await api().get(`/api/v1/admin/vehicles/${d.vehicleId}`).set('Authorization', verification).expect(200);
      await api().post(`/api/v1/vehicles/${d.vehicleId}/verify`).set('Authorization', verification).send({ decision: 'maybe' }).expect(400);
      await api().post(`/api/v1/vehicles/${d.vehicleId}/verify`).set('Authorization', verification).send({ decision: 'reject' }).expect(400);
      await api().post(`/api/v1/vehicles/${d.vehicleId}/verify`).set('Authorization', verification).send({ decision: 'reject', reason: 'Plaque illisible' }).expect(200);
      const status = await api().get(`/api/v1/vehicles/${d.vehicleId}/verification`).set('Authorization', user).expect(200);
      expect(status.body).toMatchObject({ verification: 'REJECTED', rejectionReason: 'Plaque illisible' });
    });
  });
});
