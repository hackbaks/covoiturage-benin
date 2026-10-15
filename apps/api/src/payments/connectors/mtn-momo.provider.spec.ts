import { createServer } from 'http';
import { AddressInfo } from 'net';
import { randomUUID } from 'crypto';
import { MtnSandbox } from '../sandbox/mtn-sandbox';
import { describeProviderContract } from '../testing/provider-contract';
import { MtnMomoProvider } from './mtn-momo.provider';
import { uuidFromKey } from './operator-http';
import { callbackToken } from './webhook-signature';

const SECRET = 'w'.repeat(32);
const sandbox = new MtnSandbox({ currency: 'XOF' });
let base: string;

const make = (over: Partial<ConstructorParameters<typeof MtnMomoProvider>[0]> = {}) =>
  new MtnMomoProvider({
    baseUrl: base, targetEnvironment: 'sandbox', currency: 'XOF',
    collection: sandbox.credentials.collection, disbursement: sandbox.credentials.disbursement,
    timeoutMs: 400, chargeWaitMs: 150, pollStepMs: 25, webhookSecret: SECRET, callbackToken: callbackToken(SECRET, 'mtn'),
    ...over,
  });

const GOOD = '+22997000001';
const FAILING = '+22997000000';
const WAITING = '+22997000002';
const REJECTED = '+22997000003';
const chargeReq = (key: string, phone = GOOD, amountXof = 2000) => ({ idempotencyKey: key, amountXof, method: 'MTN_MOMO' as const, phone, reference: randomUUID() });

beforeAll(async () => {
  base = await sandbox.start();
});
afterAll(() => sandbox.stop());
beforeEach(() => {
  sandbox.outage = false;
  sandbox.latencyMs = 0;
  sandbox.dropNext = 0;
  sandbox.loseReplyNext = 0;
  sandbox.revokeTokens = false;
});

describeProviderContract('MTN MoMo (bac à sable)', { provider: () => make(), goodPhone: GOOD, failingPhone: FAILING });

describe('MtnMomoProvider', () => {
  it('traduit les motifs MTN en messages lisibles', async () => {
    expect(await make().charge(chargeReq(`k-${randomUUID()}`, FAILING))).toEqual({ ok: false, reason: 'Solde insuffisant sur le compte Mobile Money' });
    expect(await make().charge(chargeReq(`k-${randomUUID()}`, REJECTED))).toEqual({ ok: false, reason: 'Paiement refusé sur le téléphone' });
  });

  it('un débit non validé reste « en attente » (jamais un échec) puis aboutit après validation du client', async () => {
    const provider = make();
    const key = `k-${randomUUID()}`;
    const result = await provider.charge(chargeReq(key, WAITING));
    expect(result).toMatchObject({ ok: false, pending: true });
    expect(await provider.getStatus('charge', key)).toEqual({ state: 'PENDING' });

    await sandbox.approve(uuidFromKey(`charge:${key}`));
    expect(await provider.getStatus('charge', key)).toMatchObject({ state: 'SUCCESS', amountXof: 2000 });
    // Rejeu avec la même clé : la demande existe déjà (409), le connecteur lit l'état au lieu de redébiter.
    expect(await provider.charge(chargeReq(key, WAITING))).toMatchObject({ ok: true });
    expect(sandbox.all('requesttopay').filter((t) => t.referenceId === uuidFromKey(`charge:${key}`))).toHaveLength(1);
  });

  it('le client refuse sur son téléphone après coup : l’état devient FAILED', async () => {
    const provider = make();
    const key = `k-${randomUUID()}`;
    await provider.charge(chargeReq(key, WAITING));
    await sandbox.fail(uuidFromKey(`charge:${key}`), 'APPROVAL_REJECTED');
    expect(await provider.getStatus('charge', key)).toEqual({ state: 'FAILED', reason: 'Paiement refusé sur le téléphone' });
  });

  it('réponse perdue après un débit réussi : la reprise avec la même clé ne débite pas deux fois', async () => {
    const provider = make();
    const key = `k-${randomUUID()}`;
    sandbox.loseReplyNext = 1;
    await expect(provider.charge(chargeReq(key))).rejects.toThrow(/injoignable/);
    const before = sandbox.all('requesttopay').length;
    expect(before).toBeGreaterThanOrEqual(1);
    expect(await provider.charge(chargeReq(key))).toMatchObject({ ok: true });
    expect(sandbox.all('requesttopay')).toHaveLength(before);
  });

  it('délai dépassé : exception (résultat inconnu), jamais un échec', async () => {
    sandbox.latencyMs = 900;
    await expect(make().charge(chargeReq(`k-${randomUUID()}`))).rejects.toThrow(/Délai dépassé/);
  });

  it('panne de l’opérateur (503) : exception, y compris pour la lecture du statut', async () => {
    const provider = make();
    sandbox.outage = true;
    await expect(provider.charge(chargeReq(`k-${randomUUID()}`))).rejects.toThrow(/503/);
    await expect(provider.getStatus('charge', 'k-any')).rejects.toThrow();
    sandbox.outage = false;
    expect(await provider.charge(chargeReq(`k-${randomUUID()}`))).toMatchObject({ ok: true });
  });

  it('jeton révoqué avant son expiration : renouvelé une fois, sans erreur visible', async () => {
    const provider = make();
    expect(await provider.charge(chargeReq(`k-${randomUUID()}`))).toMatchObject({ ok: true });
    sandbox.revokeTokens = true;
    expect(await provider.charge(chargeReq(`k-${randomUUID()}`))).toMatchObject({ ok: true });
  });

  it('identifiants invalides : exception (configuration à corriger), pas un refus de paiement', async () => {
    const bad = make({ collection: { ...sandbox.credentials.collection, apiKey: 'faux' } });
    await expect(bad.charge(chargeReq(`k-${randomUUID()}`))).rejects.toThrow(/jeton collection/);
  });

  it('statut inconnu renvoyé par l’opérateur : ni succès ni échec, exception', async () => {
    const provider = make();
    const key = `k-${randomUUID()}`;
    await provider.charge(chargeReq(key));
    sandbox.find(uuidFromKey(`charge:${key}`))!.status = 'EN_COURS_DE_REVUE' as never;
    await expect(provider.getStatus('charge', key)).rejects.toThrow(/inattendue/);
  });

  it('montant ou numéro invalide : refus définitif (400), rien n’est débité', async () => {
    expect(await make().charge(chargeReq(`k-${randomUUID()}`, GOOD, 0))).toMatchObject({ ok: false });
    expect(await make().charge(chargeReq(`k-${randomUUID()}`, 'abc'))).toMatchObject({ ok: false });
  });

  it('ajoute l’indicatif 229 au numéro local et envoie le montant entier en chaîne', async () => {
    const key = `k-${randomUUID()}`;
    await make().charge(chargeReq(key, '97000001'));
    expect(sandbox.find(uuidFromKey(`charge:${key}`))).toMatchObject({ msisdn: '22997000001', amount: '2000', currency: 'XOF' });
  });

  describe('remboursement', () => {
    it('partiel puis complément, jamais au-delà du débit', async () => {
      const provider = make();
      const chargeKey = `k-${randomUUID()}`;
      await provider.charge(chargeReq(chargeKey));
      const refund = (amountXof: number) =>
        provider.refund({ idempotencyKey: `r-${randomUUID()}`, providerRef: null, amountXof, method: 'MTN_MOMO', reference: randomUUID(), chargeIdempotencyKey: chargeKey });
      expect(await refund(500)).toMatchObject({ ok: true });
      expect(await refund(1500)).toMatchObject({ ok: true });
      expect(await refund(1)).toMatchObject({ ok: false });
    });

    it('sans débit d’origine réussi : refus', async () => {
      const provider = make();
      const result = await provider.refund({ idempotencyKey: `r-${randomUUID()}`, providerRef: null, amountXof: 100, method: 'MTN_MOMO', reference: randomUUID(), chargeIdempotencyKey: `jamais-${randomUUID()}` });
      expect(result).toMatchObject({ ok: false });
    });

    it('exige la référence du débit d’origine', async () => {
      const result = await make().refund({ idempotencyKey: 'r-1', providerRef: 'x', amountXof: 100, method: 'MTN_MOMO', reference: 'p' });
      expect(result).toMatchObject({ ok: false });
    });
  });

  it('reversement refusé : échec définitif avec motif', async () => {
    expect(await make().payout({ idempotencyKey: `p-${randomUUID()}`, amountXof: 900, phone: FAILING, reference: randomUUID() })).toMatchObject({ ok: false });
  });

  describe('webhook', () => {
    const input = (body: unknown, query: Record<string, unknown>) => ({ headers: {}, rawBody: Buffer.from(typeof body === 'string' ? body : JSON.stringify(body)), query, now: new Date() });
    const token = callbackToken(SECRET, 'mtn');

    it('accepte un rappel portant le jeton et retrouve le paiement par externalId', () => {
      const v = make().verifyWebhook(input({ externalId: 'pay-1', status: 'SUCCESSFUL' }, { token, kind: 'refund' }));
      expect(v).toMatchObject({ valid: true, event: { kind: 'refund', reference: 'pay-1' } });
      expect(v.valid && v.event.eventId).toHaveLength(64);
    });

    it('rejette un jeton faux ou absent, un corps illisible ou sans référence', () => {
      const p = make();
      expect(p.verifyWebhook(input({ externalId: 'x' }, { token: 'faux' }))).toMatchObject({ valid: false });
      expect(p.verifyWebhook(input({ externalId: 'x' }, {}))).toMatchObject({ valid: false });
      expect(p.verifyWebhook(input('pas du json', { token }))).toMatchObject({ valid: false });
      expect(p.verifyWebhook(input({ status: 'SUCCESSFUL' }, { token }))).toMatchObject({ valid: false });
    });

    it('sans secret configuré, aucun rappel n’est accepté', () => {
      expect(make({ webhookSecret: undefined }).verifyWebhook(input({ externalId: 'x' }, { token }))).toMatchObject({ valid: false });
    });

    it('le même corps donne le même identifiant d’évènement (anti-rejeu)', () => {
      const p = make();
      const a = p.verifyWebhook(input({ externalId: 'x', status: 'SUCCESSFUL' }, { token }));
      const b = p.verifyWebhook(input({ externalId: 'x', status: 'SUCCESSFUL' }, { token }));
      expect(a.valid && b.valid && a.event.eventId === b.event.eventId).toBe(true);
    });

    it('le bac à sable rappelle l’URL transmise (PUT) avec jeton et type d’opération', async () => {
      const received: { method?: string; url?: string; body: string }[] = [];
      const server = createServer((req, res) => {
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          received.push({ method: req.method, url: req.url, body });
          res.writeHead(200).end();
        });
      });
      await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1/payments/webhooks/mtn`;
      try {
        const provider = make({ callbackUrl: url, callbackToken: token });
        const req = chargeReq(`k-${randomUUID()}`);
        await provider.charge(req);
        await new Promise((r) => setTimeout(r, 100));
        expect(received).toHaveLength(1);
        expect(received[0]).toMatchObject({ method: 'PUT' });
        expect(received[0].url).toContain(`token=${token}`);
        expect(received[0].url).toContain('kind=charge');
        expect(JSON.parse(received[0].body)).toMatchObject({ externalId: req.reference, status: 'SUCCESSFUL' });
      } finally {
        server.close();
      }
    });
  });
});
