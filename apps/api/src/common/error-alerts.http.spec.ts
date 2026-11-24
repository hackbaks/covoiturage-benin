import { BadRequestException, Controller, Get, INestApplication } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AlertingExceptionFilter, ErrorAlerts } from './error-alerts';

@Controller('t')
class Boom {
  @Get('crash/:id') crash() { throw new TypeError('plantage interne'); }
  @Get('bad') bad() { throw new BadRequestException('mauvaise requête'); }
}

describe('filtre d’alertes dans une vraie application Nest', () => {
  let app: INestApplication;
  const doFetch = jest.fn().mockResolvedValue({ ok: true });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [Boom],
      providers: [{ provide: ErrorAlerts, useValue: new ErrorAlerts('https://hooks.test/x', doFetch as never) }, { provide: APP_FILTER, useClass: AlertingExceptionFilter }],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());

  it('répond 500 comme avant et alerte une fois, avec la route modèle (jamais l’identifiant)', async () => {
    const res = await request(app.getHttpServer()).get('/t/crash/abc-123');
    expect(res.status).toBe(500);
    expect(doFetch).toHaveBeenCalledTimes(1);
    const text = JSON.parse(doFetch.mock.calls[0][1].body).text as string;
    expect(text).toContain('/t/crash/:id');
    expect(text).not.toContain('abc-123');
  });

  it('n’alerte pas pour une erreur 4xx et garde sa réponse', async () => {
    doFetch.mockClear();
    const res = await request(app.getHttpServer()).get('/t/bad');
    expect(res.status).toBe(400);
    expect(doFetch).not.toHaveBeenCalled();
  });
});
