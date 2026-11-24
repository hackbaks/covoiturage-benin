/** SMS entrants Twilio : signature obligatoire, STOP / START sur les préférences réelles. */
import './twilio-inbound.env';
import { INestApplication } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { bootApp } from './http-kit';
import { twilioSignature } from '../src/sms/twilio-signature';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const URL = 'https://api.test.bj/api/v1/sms/twilio/inbound';

run('Twilio : SMS entrants', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  let app: INestApplication;
  let api: () => import('supertest').Agent;

  beforeAll(async () => {
    const kit = await bootApp(s);
    app = kit.app;
    api = kit.api as never;
  });
  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  const send = (params: Record<string, string>, token = process.env.TWILIO_AUTH_TOKEN!) =>
    api().post('/api/v1/sms/twilio/inbound').set('X-Twilio-Signature', twilioSignature(token, URL, params)).type('form').send(params);

  it('refuse un appel sans signature ou avec une mauvaise signature', async () => {
    const params = { From: '+22900000000', Body: 'STOP' };
    expect((await api().post('/api/v1/sms/twilio/inbound').type('form').send(params)).status).toBe(401);
    expect((await send(params, 'autre-jeton')).status).toBe(401);
  });

  it('STOP désactive les SMS de notification de la personne, START les réactive, AIDE explique', async () => {
    const u = await fx.user();
    const phone = (await s.prisma.user.findUniqueOrThrow({ where: { id: u.id } })).phone;
    const allow = async () => (await s.prisma.userPreference.findUniqueOrThrow({ where: { userId: u.id } })).allowSms;
    expect(await allow()).toBe(true);

    const stop = await send({ From: phone, Body: ' stop ' });
    expect(stop.status).toBe(200);
    expect(stop.headers['content-type']).toContain('text/xml');
    expect(stop.text).toContain('Vous ne recevrez plus');
    expect(await allow()).toBe(false);

    expect((await send({ From: phone, Body: 'START' })).status).toBe(200);
    expect(await allow()).toBe(true);

    const help = await send({ From: phone, Body: 'AIDE' });
    expect(help.text).toContain('STOP');
    expect(await allow()).toBe(true);
  });

  it('ignore un message quelconque et un numéro inconnu sans erreur', async () => {
    expect((await send({ From: '+22900000001', Body: 'bonjour' })).text).toBe('<?xml version="1.0" encoding="UTF-8"?><Response></Response>');
    expect((await send({ From: '+22900000002', Body: 'STOP' })).status).toBe(200);
  });
});
