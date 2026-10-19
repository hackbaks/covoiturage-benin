/** Administration par HTTP : droits par rôle, ré-authentification, suspension effective, paramètres, exports. */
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

run('Administration (HTTP, PostGIS)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const s = buildServices();
  const fx = new Fixture(s);
  const api = () => request(app.getHttpServer());

  async function auth(userId: string, authenticatedAt = new Date()) {
    const session = await s.prisma.authSession.create({
      data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000), authenticatedAt },
    });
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
    await s.prisma.setting.deleteMany({ where: { key: { in: ['fare', 'limits.tripsPer24h', 'booking.responseHours', 'abuse'] } } });
    await app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  describe('droits par rôle', () => {
    it('un utilisateur ordinaire est refusé partout', async () => {
      const u = await fx.user();
      const a = await auth(u.id);
      for (const path of ['stats', 'users', 'reports', 'trips', 'settings', 'audit-logs', 'roles', 'emergencies', 'abuse-flags']) {
        await api().get(`/api/v1/admin/${path}`).set('Authorization', a).expect(403);
      }
    });

    it("/admin/me renvoie le rôle de l'administrateur connecté", async () => {
      const a = await fx.admin('MODERATION');
      const res = await api().get('/api/v1/admin/me').set('Authorization', await auth(a.id)).expect(200);
      expect(res.body).toMatchObject({ id: a.id, role: 'MODERATION' });
      expect(res.body.phone).toBeUndefined();
    });

    it('chaque rôle accède à son périmètre et à rien d’autre', async () => {
      const support = await auth((await fx.admin('SUPPORT')).id);
      const moderation = await auth((await fx.admin('MODERATION')).id);
      const verification = await auth((await fx.admin('VERIFICATION')).id);
      const finance = await auth((await fx.admin('FINANCE')).id);
      const root = await auth((await fx.admin('SUPER_ADMIN')).id);
      const get = (path: string, token: string) => api().get(`/api/v1/admin/${path}`).set('Authorization', token);

      await get('stats', finance).expect(200); // tout administrateur voit les indicateurs
      await get('users', support).expect(200);
      await get('users', verification).expect(200);
      await get('users', finance).expect(403);
      await get('reports', moderation).expect(200);
      await get('reports', verification).expect(403);
      await get('trips', finance).expect(200);
      await get('abuse-flags', support).expect(403);
      await get('abuse-flags', moderation).expect(200);
      // Réservé au super-administrateur
      for (const path of ['settings', 'audit-logs', 'roles']) {
        await get(path, moderation).expect(403);
        await get(path, support).expect(403);
        await get(path, root).expect(200);
      }
      await get('users', root).expect(200);
    });
  });

  describe('ré-authentification', () => {
    it('une session ouverte il y a plus de 12 h doit se reconnecter, même avec un jeton valide', async () => {
      const admin = await fx.admin('SUPPORT');
      const old = await auth(admin.id, new Date(Date.now() - 13 * 3_600_000));
      const res = await api().get('/api/v1/admin/users').set('Authorization', old).expect(403);
      expect(res.body.code).toBe('REAUTH_REQUIRED');
      await api().get('/api/v1/admin/users').set('Authorization', await auth(admin.id)).expect(200);
      // Un utilisateur ordinaire n'est pas concerné par cette règle
      const u = await fx.user();
      await api().get('/api/v1/me').set('Authorization', await auth(u.id, new Date(Date.now() - 48 * 3_600_000))).expect(200);
    });
  });

  describe('suspension', () => {
    it('est immédiate : accès coupé, trajets et réservations annulés, participants prévenus, journalisée', async () => {
      const moderator = await fx.admin('MODERATION');
      const mAuth = await auth(moderator.id);
      const driver = await fx.user({ driver: true });
      const dAuth = await auth(driver.id);
      const pax = await fx.user();
      const trip = await fx.trip(driver, 2);
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, booking.id);

      await api().get('/api/v1/me').set('Authorization', dAuth).expect(200);
      await api().post(`/api/v1/admin/users/${driver.id}/suspension`).set('Authorization', mAuth).send({ suspended: true }).expect(400); // motif obligatoire
      const res = await api().post(`/api/v1/admin/users/${driver.id}/suspension`).set('Authorization', mAuth).send({ suspended: true, reason: 'Conduite dangereuse confirmée' }).expect(200);
      expect(res.body).toMatchObject({ status: 'SUSPENDED', cancelledTrips: 1 });

      await api().get('/api/v1/me').set('Authorization', dAuth).expect(401); // coupé immédiatement
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).status).toBe('CANCELLED');
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('CANCELLED');
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'TRIP_CANCELLED', channel: 'PUSH' } })).toBe(1);
      const log = await s.prisma.auditLog.findFirstOrThrow({ where: { action: 'USER_SUSPENDED', targetId: driver.id } });
      expect(log.actorId).toBe(moderator.id);
      expect(log.metadata).toMatchObject({ reason: 'Conduite dangereuse confirmée' });

      // Réactivation
      await api().post(`/api/v1/admin/users/${driver.id}/suspension`).set('Authorization', mAuth).send({ suspended: false }).expect(200);
      await api().get('/api/v1/me').set('Authorization', await auth(driver.id)).expect(200);
    });

    it("un modérateur ne peut ni se suspendre, ni suspendre un super-administrateur", async () => {
      const moderator = await fx.admin('MODERATION');
      const root = await fx.admin('SUPER_ADMIN');
      const mAuth = await auth(moderator.id);
      await api().post(`/api/v1/admin/users/${moderator.id}/suspension`).set('Authorization', mAuth).send({ suspended: true, reason: 'x' }).expect(400);
      await api().post(`/api/v1/admin/users/${root.id}/suspension`).set('Authorization', mAuth).send({ suspended: true, reason: 'x' }).expect(403);
    });

    it('la résolution d’un signalement peut suspendre la personne visée, avec une décision motivée', async () => {
      const moderator = await fx.admin('MODERATION');
      const mAuth = await auth(moderator.id);
      const pax = await fx.user();
      const target = await fx.user();
      const report = await s.reports.create(pax.id, { reason: 'HARASSMENT', targetId: target.id, details: 'Messages insistants' });

      const list = await api().get('/api/v1/admin/reports').query({ status: 'OPEN' }).set('Authorization', mAuth).expect(200);
      expect(list.body.some((r: any) => r.id === report.id)).toBe(true);
      const detail = await api().get(`/api/v1/admin/reports/${report.id}`).set('Authorization', mAuth).expect(200);
      expect(detail.body.target.firstName).toBeDefined();

      await api().post(`/api/v1/admin/reports/${report.id}/resolve`).set('Authorization', mAuth).send({ status: 'RESOLVED' }).expect(400); // décision obligatoire
      await api().post(`/api/v1/admin/reports/${report.id}/resolve`).set('Authorization', mAuth).send({ status: 'RESOLVED', resolution: 'Harcèlement avéré', suspendTarget: true }).expect(200);
      expect((await s.prisma.user.findUniqueOrThrow({ where: { id: target.id } })).status).toBe('SUSPENDED');
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id: report.id } })).toMatchObject({ status: 'RESOLVED', handledBy: moderator.id });
    });
  });

  describe('numéros de téléphone', () => {
    it('masqués dans la liste et le dossier ; révélation réservée au support, motivée et journalisée', async () => {
      const support = await fx.admin('SUPPORT');
      const moderator = await fx.admin('MODERATION');
      const target = await fx.user();
      const sAuth = await auth(support.id);
      const full = (await s.prisma.user.findUniqueOrThrow({ where: { id: target.id } })).phone;

      const list = await api().get(`/api/v1/admin/users?search=${encodeURIComponent(full)}`).set('Authorization', sAuth).expect(200);
      expect(list.body.items[0].phone).toContain('••');
      expect(JSON.stringify(list.body)).not.toContain(full);
      const detail = await api().get(`/api/v1/admin/users/${target.id}`).set('Authorization', sAuth).expect(200);
      expect(JSON.stringify(detail.body)).not.toContain(full);

      await api().post(`/api/v1/admin/users/${target.id}/reveal-phone`).set('Authorization', sAuth).send({}).expect(400);
      await api().post(`/api/v1/admin/users/${target.id}/reveal-phone`).set('Authorization', sAuth).send({ reason: 'abc' }).expect(400);
      await api().post(`/api/v1/admin/users/${target.id}/reveal-phone`).set('Authorization', await auth(moderator.id)).send({ reason: 'Rappel du conducteur' }).expect(403);
      const ok = await api().post(`/api/v1/admin/users/${target.id}/reveal-phone`).set('Authorization', sAuth).send({ reason: 'Rappel du conducteur' }).expect(200);
      expect(ok.body).toEqual({ userId: target.id, phone: full });
      const log = await s.prisma.auditLog.findFirstOrThrow({ where: { action: 'USER_PHONE_REVEALED', actorId: support.id, targetId: target.id } });
      expect(log.metadata).toEqual({ reason: 'Rappel du conducteur' });
      expect(JSON.stringify(log)).not.toContain(full);
    });
  });

  describe('paramètres et rôles', () => {
    it('valide strictement les paramètres, les applique et journalise avant / après', async () => {
      const root = await fx.admin('SUPER_ADMIN');
      const rAuth = await auth(root.id);
      const put = (key: string, value: unknown, reason: string | undefined = 'Ajustement de test') => api().put(`/api/v1/admin/settings/${key}`).set('Authorization', rAuth).send({ value, reason });

      await put('inconnu', 1).expect(404);
      await put('limits.tripsPer24h', 0).expect(400);
      await put('limits.tripsPer24h', 'beaucoup').expect(400);
      await put('fare', { perKmXof: 50, minXof: 5000, maxXof: 300, capMultiplier: 1 }).expect(400); // min > max
      await put('emergency.numbers', [{ label: 'x', number: 'pas-un-numero' }]).expect(400);

      await put('limits.tripsPer24h', 9, undefined as unknown as string).expect(200); // motif par défaut
      await put('limits.tripsPer24h', 8, '').expect(400); // motif obligatoire
      await put('limits.tripsPer24h', 8, 'abc').expect(400);
      await put('limits.tripsPer24h', 9).expect(200);
      expect((await s.prisma.setting.findUniqueOrThrow({ where: { key: 'limits.tripsPer24h' } })).value).toBe(9);
      await put('limits.tripsPer24h', 4).expect(200);
      const log = await s.prisma.auditLog.findFirstOrThrow({ where: { action: 'SETTING_CHANGED', actorId: root.id }, orderBy: { createdAt: 'desc' } });
      expect(log.metadata).toMatchObject({ before: 9, after: 4, reason: 'Ajustement de test' });
      const all = await api().get('/api/v1/admin/settings').set('Authorization', rAuth).expect(200);
      expect(all.body['limits.tripsPer24h']).toBe(4);
      expect(all.body.fare).toHaveProperty('perKmXof');
    });

    it('attribue et retire un rôle, sans se retirer soi-même', async () => {
      const root = await fx.admin('SUPER_ADMIN');
      const rAuth = await auth(root.id);
      const newcomer = await fx.user();
      await api().post('/api/v1/admin/roles').set('Authorization', rAuth).send({ userId: newcomer.id, role: 'SUPERADMIN' }).expect(400);
      await api().post('/api/v1/admin/roles').set('Authorization', rAuth).send({ userId: newcomer.id, role: 'SUPPORT' }).expect(200);
      await api().get('/api/v1/admin/users').set('Authorization', await auth(newcomer.id)).expect(200);
      await api().delete(`/api/v1/admin/roles/${newcomer.id}`).set('Authorization', rAuth).expect(200);
      await api().get('/api/v1/admin/users').set('Authorization', await auth(newcomer.id)).expect(403);
      await api().delete(`/api/v1/admin/roles/${root.id}`).set('Authorization', rAuth).expect(400);
    });
  });

  describe('supervision', () => {
    it('renvoie des indicateurs cohérents, avec null (et non 0) quand une donnée manque', async () => {
      const root = await fx.admin('SUPER_ADMIN');
      const res = await api().get('/api/v1/admin/stats').query({ days: 7 }).set('Authorization', await auth(root.id)).expect(200);
      expect(res.body).toMatchObject({ period: { days: 7 }, users: expect.any(Object), drivers: expect.any(Object), queues: expect.any(Object) });
      expect(res.body.users.total).toBeGreaterThanOrEqual(1);
      for (const v of Object.values(res.body.rates)) expect(v === null || (typeof v === 'number' && v >= 0)).toBe(true);
      await api().get('/api/v1/admin/stats').query({ days: 'abc' }).set('Authorization', await auth(root.id)).expect(400);
    });

    it('refuse les paramètres de pagination ou de période invalides au lieu de les remplacer', async () => {
      const a = await auth((await fx.admin('MODERATION')).id);
      for (const q of ['take=abc', 'take=1000', 'take=0', 'skip=-1', 'status=INCONNU']) {
        await api().get(`/api/v1/admin/reports?${q}`).set('Authorization', a).expect(400);
        await api().get(`/api/v1/admin/drivers?${q}`).set('Authorization', a).expect(400);
      }
      await api().get('/api/v1/admin/reports?take=10&skip=0&status=OPEN').set('Authorization', a).expect(200);
    });

    it('lit le taux de matching à partir du journal des recherches', async () => {
      const pax = await fx.user();
      const driver = await fx.user({ driver: true });
      const trip = await fx.trip(driver, 2);
      const q = { originLat: COTONOU.lat, originLng: COTONOU.lng, destLat: PORTO_NOVO.lat, destLng: PORTO_NOVO.lng, departAt: trip.departureAt, windowMin: 60, seats: 1, maxWalkM: 1500 };
      await s.matching.search(pax.id, q);
      await s.matching.search(pax.id, { ...q, departAt: new Date(trip.departureAt.getTime() + 20 * 3_600_000) });
      await new Promise((r) => setTimeout(r, 300)); // le journal est écrit en tâche de fond
      const events = await s.prisma.searchEvent.findMany({ where: { userId: pax.id }, orderBy: { createdAt: 'asc' } });
      expect(events.map((e) => e.resultCount > 0)).toEqual([true, false]);
      expect(JSON.stringify(events)).not.toMatch(/lat|lng/i); // aucune position conservée
    });

    it('exporte en CSV avec les bons droits, neutralise les formules et journalise', async () => {
      const finance = await auth((await fx.admin('FINANCE')).id);
      const support = await auth((await fx.admin('SUPPORT')).id);
      await fx.user();

      await api().get('/api/v1/admin/export/users.csv').set('Authorization', finance).expect(403); // téléphones : pas pour la finance
      const trips = await api().get('/api/v1/admin/export/trips.csv').set('Authorization', finance).expect(200);
      expect(trips.headers['content-type']).toContain('text/csv');
      expect(trips.headers['content-disposition']).toContain('attachment');
      expect(trips.text.startsWith('﻿id,driverId,originLabel')).toBe(true);
      expect(trips.text).not.toMatch(/lat|lng|position/i);

      const users = await api().get('/api/v1/admin/export/users.csv').set('Authorization', support).expect(200);
      expect(users.text).toContain("'+229"); // le « + » initial est neutralisé
      expect(users.text).not.toMatch(/\+22988\d{6}/); // numéro masqué dans l'export
      await api().get('/api/v1/admin/export/bookings.csv').set('Authorization', finance).expect(200);
      expect(await s.prisma.auditLog.count({ where: { action: 'EXPORT' } })).toBeGreaterThanOrEqual(3);
    });

    it('le journal d’audit est filtrable par le super-administrateur', async () => {
      const root = await fx.admin('SUPER_ADMIN');
      const rAuth = await auth(root.id);
      await api().get('/api/v1/admin/export/trips.csv').set('Authorization', rAuth).expect(200);
      const logs = await api().get('/api/v1/admin/audit-logs').query({ actorId: root.id, action: 'export' }).set('Authorization', rAuth).expect(200);
      expect(logs.body.length).toBeGreaterThanOrEqual(1);
      expect(logs.body.every((l: any) => l.actorId === root.id)).toBe(true);
    });
  });

  describe('sécurité utilisateur par HTTP', () => {
    it('signalement, blocage, urgence et partage : validation et droits', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const stranger = await fx.user();
      const trip = await fx.trip(driver, 2);
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, booking.id);
      const [pAuth, dAuth, sAuth] = [await auth(pax.id), await auth(driver.id), await auth(stranger.id)];

      await api().post('/api/v1/reports').set('Authorization', pAuth).send({ reason: 'SAFETY', bookingId: booking.id }).expect(201);
      await api().post('/api/v1/reports').set('Authorization', pAuth).send({ reason: 'INVENTE' }).expect(400);
      await api().post('/api/v1/reports').set('Authorization', sAuth).send({ reason: 'SAFETY', bookingId: booking.id }).expect(404);

      await api().post('/api/v1/emergency').set('Authorization', pAuth).send({ lat: 200, lng: 2 }).expect(400);
      await api().post('/api/v1/emergency').set('Authorization', pAuth).send({ lat: 6.4 }).expect(400); // une coordonnée seule est incohérente
      await api().post('/api/v1/emergency').set('Authorization', pAuth).send({ note: 'GPS indisponible' }).expect(200); // sans position : accepté
      const sos = await api().post('/api/v1/emergency').set('Authorization', pAuth).send({ lat: 6.4, lng: 2.4, tripId: trip.id }).expect(200);
      expect(sos.body.numbers.length).toBeGreaterThan(0);
      await api().post('/api/v1/emergency').set('Authorization', sAuth).send({ lat: 6.4, lng: 2.4, tripId: trip.id }).expect(404);

      const link = await api().post(`/api/v1/trips/${trip.id}/share`).set('Authorization', dAuth).send({ label: 'Maman' }).expect(201);
      const token = link.body.url.split('/').pop();
      const pub = await api().get(`/api/v1/shared/${token}`).expect(200); // sans authentification
      expect(pub.body.driverFirstName).toBeDefined();
      expect(pub.headers['cache-control']).toContain('no-store');
      await api().get('/api/v1/shared/jeton-inexistant').expect(404);
      await api().post(`/api/v1/trips/${trip.id}/share`).set('Authorization', sAuth).send({}).expect(404);

      await api().post('/api/v1/blocks').set('Authorization', pAuth).send({ userId: 'pas-un-uuid' }).expect(400);
      await api().post('/api/v1/blocks').set('Authorization', pAuth).send({ userId: driver.id }).expect(200);
      expect((await api().get('/api/v1/blocks').set('Authorization', pAuth).expect(200)).body).toHaveLength(1);
      await api().delete(`/api/v1/blocks/${driver.id}`).set('Authorization', pAuth).expect(200);
    });
  });
});
