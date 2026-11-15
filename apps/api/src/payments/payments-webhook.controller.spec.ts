import { createHmac } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PaymentsWebhookController } from './payments-webhook.controller';
import { PaymentsService } from './payments.service';

const SECRET = 'wh_sandbox_secret_for_tests';
const sign = (ts: number, body: string, secret = SECRET) => `t=${ts},s=${createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex')}`;
const nowTs = () => Math.floor(Date.now() / 1000);
const EVENT = JSON.stringify({ id: 'evt_1', name: 'transaction.approved', entity: { id: 12345 } });

describe('Webhook FedaPay (HTTP)', () => {
  let app: INestApplication;
  const reconcile = jest.fn();
  const env: Record<string, unknown> = { PAYMENT_PROVIDER: 'fedapay', FEDAPAY_WEBHOOK_SECRET: SECRET };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [PaymentsWebhookController],
      providers: [
        { provide: PaymentsService, useValue: { reconcileByProviderRef: reconcile } },
        { provide: ConfigService, useValue: { get: (k: string) => env[k] } },
      ],
    }).compile();
    app = mod.createNestApplication({ rawBody: true });
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => { reconcile.mockReset().mockResolvedValue('held'); env.PAYMENT_PROVIDER = 'fedapay'; });

  const post = (body: string, signature?: string) => {
    const req = request(app.getHttpServer()).post('/payments/webhooks/fedapay').set('Content-Type', 'application/json');
    return (signature ? req.set('X-FEDAPAY-SIGNATURE', signature) : req).send(body);
  };

  it('signature valide : rapproche la transaction concernée et répond 200', async () => {
    const res = await post(EVENT, sign(nowTs(), EVENT));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ received: true });
    expect(reconcile).toHaveBeenCalledWith('12345');
  });

  it('la signature porte sur le corps brut : un JSON re-formaté avec la même signature est refusé', async () => {
    const signature = sign(nowTs(), EVENT);
    const res = await post(JSON.stringify(JSON.parse(EVENT), null, 2), signature);
    expect(res.status).toBe(400);
    expect(reconcile).not.toHaveBeenCalled();
  });

  it('refuse sans signature, avec une mauvaise signature, un mauvais secret et un horodatage trop ancien', async () => {
    for (const header of [undefined, 'pas une signature', sign(nowTs(), EVENT, 'wh_autre'), sign(nowTs() - 3600, EVENT)]) {
      const res = await post(EVENT, header);
      expect(res.status).toBe(400);
    }
    expect(reconcile).not.toHaveBeenCalled();
  });

  it('événement authentique mais sans transaction (client, forme inconnue) : 200 sans rien faire', async () => {
    for (const body of [JSON.stringify({ name: 'customer.created', entity: { id: 1 } }), JSON.stringify({ name: 'transaction.approved' })]) {
      expect((await post(body, sign(nowTs(), body))).status).toBe(200);
    }
    expect(reconcile).not.toHaveBeenCalled();
  });

  it('corps non JSON mais correctement signé : 400', async () => {
    const body = 'pas du json';
    expect((await post(body, sign(nowTs(), body))).status).toBe(400);
  });

  it('transaction inconnue : 200 (FedaPay ne doit pas réessayer indéfiniment)', async () => {
    reconcile.mockResolvedValue('unknown');
    expect((await post(EVENT, sign(nowTs(), EVENT))).status).toBe(200);
  });

  it('traitement en échec (base indisponible) : 500 pour que FedaPay renvoie l’événement', async () => {
    reconcile.mockRejectedValue(new Error('base indisponible'));
    expect((await post(EVENT, sign(nowTs(), EVENT))).status).toBe(500);
  });

  it('introuvable quand FedaPay n’est pas le fournisseur configuré', async () => {
    env.PAYMENT_PROVIDER = 'stub';
    expect((await post(EVENT, sign(nowTs(), EVENT))).status).toBe(404);
    expect(reconcile).not.toHaveBeenCalled();
  });

  it('secret non configuré : refuse tout, même une signature calculée avec un secret vide', async () => {
    env.FEDAPAY_WEBHOOK_SECRET = '';
    expect((await post(EVENT, sign(nowTs(), EVENT, ''))).status).toBe(400);
    env.FEDAPAY_WEBHOOK_SECRET = SECRET;
  });
});
