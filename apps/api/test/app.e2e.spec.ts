import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://x:x@localhost:5432/x';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = 'a'.repeat(32);
process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
process.env.JOBS_ENABLED = 'false';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('API (e2e, base simulée)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const prismaMock = {
      $connect: jest.fn(),
      $disconnect: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
      authSession: { findUnique: jest.fn().mockResolvedValue(null) },
    };
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /health répond ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('refuse un numéro invalide (400)', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/otp/request').send({ phone: 'abc' }).expect(400);
  });

  it('refuse les champs inconnus (400)', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/otp/request')
      .send({ phone: '+22901000000', admin: true })
      .expect(400);
  });

  it('protège /me sans jeton (401)', async () => {
    await request(app.getHttpServer()).get('/api/v1/me').expect(401);
  });

  it.each([
    ['GET', '/api/v1/drivers/me'],
    ['POST', '/api/v1/drivers/apply'],
    ['GET', '/api/v1/vehicles'],
    ['GET', '/api/v1/admin/drivers'],
    ['POST', '/api/v1/me/device-tokens'],
    ['DELETE', '/api/v1/me'],
    ['POST', '/api/v1/bookings'],
    ['GET', '/api/v1/bookings/mine'],
    ['POST', '/api/v1/bookings/6f9619ff-8b86-d011-b42d-00c04fc964ff/accept'],
    ['GET', '/api/v1/bookings/6f9619ff-8b86-d011-b42d-00c04fc964ff/messages'],
    ['POST', '/api/v1/trips/6f9619ff-8b86-d011-b42d-00c04fc964ff/start'],
    ['GET', '/api/v1/users/6f9619ff-8b86-d011-b42d-00c04fc964ff/reputation'],
    ['GET', '/api/v1/admin/reviews/pending'],
    ['GET', '/api/v1/messages/predefined'],
  ])('%s %s exige une authentification (401)', async (method, url) => {
    await (request(app.getHttpServer()) as any)[method.toLowerCase()](url).expect(401);
  });

  it('refuse un jeton falsifié (401)', async () => {
    await request(app.getHttpServer()).get('/api/v1/me').set('Authorization', 'Bearer faux.jeton.ici').expect(401);
  });
});
