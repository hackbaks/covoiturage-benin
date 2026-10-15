/** Montage commun des tests HTTP : vraie application, vraie base, jetons signés pour des utilisateurs de test. */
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
import type { Services } from './helpers';

export async function bootApp(s: Services) {
  const app: INestApplication = (await Test.createTestingModule({ imports: [AppModule] }).compile()).createNestApplication({ rawBody: true });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.init();
  const jwt = app.get(JwtService);
  const api = () => request(app.getHttpServer());
  const auth = async (userId: string) => {
    const session = await s.prisma.authSession.create({ data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000) } });
    return `Bearer ${await jwt.signAsync({ sub: userId, sid: session.id })}`;
  };
  return { app, api, auth };
}
