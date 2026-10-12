/** Acceptation des conditions, de la politique de confidentialité et de la charte : vraie application, vraie base. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ??= 'a'.repeat(32);
process.env.JWT_REFRESH_SECRET ??= 'b'.repeat(32);
process.env.JOBS_ENABLED = 'false';
process.env.LEGAL_ENFORCEMENT = 'true';

import { AppModule } from '../src/app.module';
import { LEGAL_VERSIONS } from '../src/legal/legal.constants';
import { Fixture, buildServices, COTONOU, PORTO_NOVO } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Acceptation des textes juridiques (PostgreSQL)', () => {
  let app: INestApplication;
  let jwt: JwtService;
  const s = buildServices();
  const fx = new Fixture(s);
  const api = () => request(app.getHttpServer());

  async function auth(userId: string) {
    const session = await s.prisma.authSession.create({ data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000) } });
    return `Bearer ${await jwt.signAsync({ sub: userId, sid: session.id })}`;
  }
  const accept = (token: string, document: string, version = LEGAL_VERSIONS[document as keyof typeof LEGAL_VERSIONS]) =>
    api().post('/api/v1/me/legal/accept').set('Authorization', token).send({ document, version });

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

  it('publie les textes sans authentification, marqués provisoires tant qu’ils ne sont pas validés', async () => {
    const res = await api().get('/api/v1/legal').expect(200);
    expect(res.body.map((t: any) => t.document).sort()).toEqual(['DRIVER_CHARTER', 'PRIVACY', 'TERMS']);
    expect(res.body.every((t: any) => t.version && t.paragraphs.length > 0 && t.validated === false)).toBe(true);
  });

  it('refuse de réserver sans avoir accepté les conditions et la confidentialité, puis laisse passer', async () => {
    const pax = await fx.user();
    const token = await auth(pax.id);
    const noTrip = '00000000-0000-4000-8000-000000000001';

    const refused = await api().post('/api/v1/bookings').set('Authorization', token).send({ tripId: noTrip, seats: 1 }).expect(403);
    expect(refused.body.code).toBe('LEGAL_ACCEPTANCE_REQUIRED');
    expect(refused.body.documents.sort()).toEqual(['PRIVACY', 'TERMS']);

    await accept(token, 'TERMS').expect(200);
    const partial = await api().post('/api/v1/bookings').set('Authorization', token).send({ tripId: noTrip, seats: 1 }).expect(403);
    expect(partial.body.documents).toEqual(['PRIVACY']);

    const status = (await accept(token, 'PRIVACY').expect(200)).body;
    expect(status.memberUpToDate).toBe(true);
    expect(status.driverUpToDate).toBe(false);
    // Le garde laisse passer : l'erreur vient maintenant du trajet inexistant, pas des conditions.
    await api().post('/api/v1/bookings').set('Authorization', token).send({ tripId: noTrip, seats: 1 }).expect(404);
  });

  it('exige aussi la charte pour devenir conducteur et publier', async () => {
    const driver = await fx.user({ driver: true });
    const token = await auth(driver.id);
    const trip = {
      originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
      departureAt: new Date(Date.now() + 3 * 3_600_000).toISOString(), seats: 2, vehicleId: driver.vehicleId, preexistingDeclared: true,
    };
    await accept(token, 'TERMS').expect(200);
    await accept(token, 'PRIVACY').expect(200);

    const refused = await api().post('/api/v1/trips').set('Authorization', token).send(trip).expect(403);
    expect(refused.body.documents).toEqual(['DRIVER_CHARTER']);
    await api().post('/api/v1/drivers/apply').set('Authorization', token).expect(403);

    await accept(token, 'DRIVER_CHARTER').expect(200);
    await api().post('/api/v1/drivers/apply').set('Authorization', token).expect(200);
    await api().post('/api/v1/trips').set('Authorization', token).send(trip).expect(201);
  });

  it('refuse une version périmée et n’enregistre rien', async () => {
    const user = await fx.user();
    const token = await auth(user.id);
    const res = await accept(token, 'TERMS', '0.1-ancienne').expect(409);
    expect(res.body.code).toBe('LEGAL_VERSION_OUTDATED');
    expect(await s.prisma.legalAcceptance.count({ where: { userId: user.id } })).toBe(0);
  });

  it('est idempotent et trace la version acceptée', async () => {
    const user = await fx.user();
    const token = await auth(user.id);
    await accept(token, 'TERMS').expect(200);
    await accept(token, 'TERMS').expect(200);
    const rows = await s.prisma.legalAcceptance.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ document: 'TERMS', version: LEGAL_VERSIONS.TERMS });
  });

  it('une nouvelle version du texte rend l’acceptation précédente caduque', async () => {
    const user = await fx.user();
    const token = await auth(user.id);
    await s.prisma.legalAcceptance.create({ data: { userId: user.id, document: 'TERMS', version: '0.9-ancienne' } });
    const me = (await api().get('/api/v1/me').set('Authorization', token).expect(200)).body;
    expect(me.legal.documents.find((d: any) => d.document === 'TERMS').accepted).toBe(false);
  });

  it('GET /me expose l’état d’acceptation, et PRIVACY enregistre le consentement initial', async () => {
    const user = await fx.user();
    await s.prisma.user.update({ where: { id: user.id }, data: { consentAt: null } });
    const token = await auth(user.id);
    expect((await api().get('/api/v1/me').set('Authorization', token).expect(200)).body.legal.memberUpToDate).toBe(false);
    await accept(token, 'PRIVACY').expect(200);
    expect((await s.prisma.user.findUnique({ where: { id: user.id } }))?.consentAt).not.toBeNull();
  });

  it('rejette un document inconnu', async () => {
    const user = await fx.user();
    await api().post('/api/v1/me/legal/accept').set('Authorization', await auth(user.id)).send({ document: 'AUTRE', version: 'x' }).expect(400);
  });
});
