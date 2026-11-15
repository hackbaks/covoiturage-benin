import { ProviderPendingError } from '../provider';
import { FedaPayClient, FedaPayHttpError, FEDAPAY_BASE_URLS, unwrap, type FetchLike } from './fedapay.client';
import { FedaPayPaymentProvider, OperationStore, toE164 } from './fedapay.provider';

/** Faux FedaPay avec état : transactions, jetons, dépôts, et leurs statuts pilotés par le test. Journalise chaque requête. */
class FakeFedaPay {
  calls: { method: string; path: string; body: unknown; headers: Record<string, string> }[] = [];
  txs = new Map<number, { id: number; status: string; customer_id: number; mode?: string; amount: number }>();
  payouts = new Map<number, { id: number; status: string }>();
  nextId = 100;
  /** Statut que prendra la transaction après la demande de confirmation (ex. approved). */
  afterSend = 'pending';
  payoutAfterStart = 'started';
  failNext: { match: RegExp; status: number }[] = [];
  networkDown: RegExp | null = null;

  fetch: FetchLike = async (url, init) => {
    const path = url.replace(FEDAPAY_BASE_URLS.sandbox, '');
    const body = init.body ? JSON.parse(init.body) : undefined;
    this.calls.push({ method: init.method, path, body, headers: init.headers });
    if (this.networkDown?.test(`${init.method} ${path}`)) throw new Error('ECONNRESET');
    const fail = this.failNext.findIndex((f) => f.match.test(`${init.method} ${path}`));
    if (fail >= 0) return { ok: false, status: this.failNext.splice(fail, 1)[0].status, json: async () => ({}) };
    const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
    let m: RegExpMatchArray | null;
    if (init.method === 'POST' && path === '/transactions') {
      const id = this.nextId++;
      this.txs.set(id, { id, status: 'pending', customer_id: id + 1000, amount: body.amount });
      return ok({ 'v1/transaction': { klass: 'v1/transaction', id, status: 'pending', amount: body.amount, customer_id: id + 1000 } });
    }
    if (init.method === 'POST' && (m = path.match(/^\/transactions\/(\d+)\/token$/))) return ok({ token: `tok_${m[1]}`, url: `https://process.fedapay.com/tok_${m[1]}` });
    if (init.method === 'POST' && (m = path.match(/^\/(mtn_open|moov)$/))) {
      const id = Number(String(body.token).replace('tok_', ''));
      const tx = this.txs.get(id);
      if (tx) { tx.status = this.afterSend; tx.mode = m[1]; }
      return ok({ 'v1/transaction': { id, status: this.afterSend } });
    }
    if (init.method === 'GET' && (m = path.match(/^\/transactions\/(\d+)$/))) {
      const tx = this.txs.get(Number(m[1]));
      return tx ? ok({ 'v1/transaction': { klass: 'v1/transaction', ...tx } }) : { ok: false, status: 404, json: async () => ({}) };
    }
    if (init.method === 'POST' && path === '/payouts') {
      const id = this.nextId++;
      this.payouts.set(id, { id, status: 'pending' });
      return ok({ 'v1/payout': { klass: 'v1/payout', id, status: 'pending' } });
    }
    if (init.method === 'PUT' && path === '/payouts/start') {
      const id = body.payouts[0].id as number;
      const p = this.payouts.get(id)!;
      p.status = this.payoutAfterStart;
      return ok({ 'v1/payouts': [{ klass: 'v1/payout', id, status: p.status }] });
    }
    if (init.method === 'GET' && (m = path.match(/^\/payouts\/(\d+)$/))) {
      const p = this.payouts.get(Number(m[1]));
      return p ? ok({ 'v1/payout': { klass: 'v1/payout', ...p } }) : { ok: false, status: 404, json: async () => ({}) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  count = (method: string, re: RegExp) => this.calls.filter((c) => c.method === method && re.test(c.path)).length;
}

class MemoryStore implements OperationStore {
  data = new Map<string, string>();
  async get(key: string) { return this.data.get(key) ?? null; }
  async save(key: string, _kind: string, id: string) { if (!this.data.has(key)) this.data.set(key, id); }
}

const SECRET = 'sk_sandbox_TRES_SECRETE';
const setup = (opts: { waitMs?: number; pollMs?: number } = {}) => {
  const api = new FakeFedaPay();
  const store = new MemoryStore();
  const provider = new FedaPayPaymentProvider(new FedaPayClient(SECRET, 'sandbox', api.fetch), store, { waitMs: 50, pollMs: 10, sleep: async () => undefined, ...opts });
  return { api, store, provider };
};
const charge = { idempotencyKey: 'pay-key-0001', amountXof: 3000, method: 'MTN_MOMO' as const, phone: '97 80 80 80', reference: 'payment-1' };

describe('FedaPayPaymentProvider.charge', () => {
  it('crée la transaction, demande la confirmation au client, et confirme quand FedaPay approuve', async () => {
    const { api, provider } = setup();
    api.afterSend = 'approved';
    const result = await provider.charge(charge);
    expect(result).toEqual({ ok: true, providerRef: '100' });
    const create = api.calls.find((c) => c.path === '/transactions')!;
    expect(create.body).toMatchObject({ amount: 3000, currency: { iso: 'XOF' }, custom_metadata: { payment_id: 'payment-1', idempotency_key: 'pay-key-0001' } });
    expect((create.body as { customer: unknown }).customer).toMatchObject({ phone_number: { number: '+22997808080', country: 'bj' } });
    const send = api.calls.find((c) => c.path === '/mtn_open')!;
    expect(send.body).toEqual({ token: 'tok_100', phone_number: { number: '+22997808080', country: 'bj' } });
  });

  it('chaque requête porte la clé en Bearer et un User-Agent', async () => {
    const { api, provider } = setup();
    api.afterSend = 'approved';
    await provider.charge(charge);
    for (const c of api.calls) {
      expect(c.headers.Authorization).toBe(`Bearer ${SECRET}`);
      expect(c.headers['User-Agent']).toBeTruthy();
    }
  });

  it('Moov utilise le mode « moov » ; un statut « transferred » vaut paiement réussi', async () => {
    const { api, provider } = setup();
    api.afterSend = 'transferred';
    expect(await provider.charge({ ...charge, method: 'MOOV_MONEY' })).toEqual({ ok: true, providerRef: '100' });
    expect(api.count('POST', /^\/moov$/)).toBe(1);
  });

  it('Orange Money n’est pas proposé par FedaPay au Bénin : refus net, aucune requête', async () => {
    const { api, provider } = setup();
    expect(await provider.charge({ ...charge, method: 'ORANGE_MONEY' })).toEqual({ ok: false, reason: 'Ce moyen de paiement n’est pas disponible' });
    expect(api.calls).toHaveLength(0);
  });

  it('un paiement refusé ou annulé par le client est un échec définitif', async () => {
    for (const status of ['declined', 'canceled']) {
      const { api, provider } = setup();
      api.afterSend = status;
      expect(await provider.charge(charge)).toEqual({ ok: false, reason: 'Paiement refusé ou annulé' });
    }
  });

  it('sans décision dans le délai : ProviderPendingError (ni succès ni échec) avec la référence', async () => {
    const { api, provider } = setup();
    api.afterSend = 'pending';
    const error = await provider.charge(charge).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderPendingError);
    expect((error as ProviderPendingError).providerRef).toBe('100');
  });

  it('un statut inconnu n’est jamais pris pour un succès ni pour un échec', async () => {
    const { api, provider } = setup();
    api.afterSend = 'statut_invente';
    await expect(provider.charge(charge)).rejects.toBeInstanceOf(ProviderPendingError);
  });

  it('REJEU avec la même clé : reprend la transaction existante, n’en crée jamais une seconde', async () => {
    const { api, provider } = setup();
    api.afterSend = 'pending';
    await expect(provider.charge(charge)).rejects.toBeInstanceOf(ProviderPendingError);
    api.txs.get(100)!.status = 'approved'; // le client confirme après coup
    api.afterSend = 'approved';
    expect(await provider.charge(charge)).toEqual({ ok: true, providerRef: '100' });
    expect(api.count('POST', /^\/transactions$/)).toBe(1);
  });

  it('panne réseau après la création : la clé est déjà mémorisée, le rejeu ne duplique pas', async () => {
    const { api, provider, store } = setup();
    api.networkDown = /POST \/transactions\/\d+\/token/;
    await expect(provider.charge(charge)).rejects.toThrow('ECONNRESET');
    expect(store.data.get('charge:pay-key-0001')).toBe('100');
    api.networkDown = null;
    api.afterSend = 'approved';
    expect(await provider.charge(charge)).toEqual({ ok: true, providerRef: '100' });
    expect(api.count('POST', /^\/transactions$/)).toBe(1);
  });

  it('panne réseau à la création : erreur propagée (résultat inconnu), rien n’est mémorisé', async () => {
    const { api, provider, store } = setup();
    api.networkDown = /POST \/transactions$/;
    await expect(provider.charge(charge)).rejects.toThrow('ECONNRESET');
    expect(store.data.size).toBe(0);
  });

  it('un refus 4xx de FedaPay (validation, clé invalide) est un échec définitif sans fuite de données', async () => {
    const { api, provider } = setup();
    api.failNext.push({ match: /POST \/transactions$/, status: 422 });
    const result = await provider.charge(charge);
    expect(result).toEqual({ ok: false, reason: 'Paiement refusé par le prestataire de paiement' });
    expect(JSON.stringify(result)).not.toContain(SECRET);
    expect(JSON.stringify(result)).not.toContain('97808080');
  });

  it('un 5xx ou un 429 est une panne (résultat inconnu), pas un refus', async () => {
    for (const status of [500, 503, 429]) {
      const { api, provider } = setup();
      api.failNext.push({ match: /POST \/transactions$/, status });
      await expect(provider.charge(charge)).rejects.toBeInstanceOf(FedaPayHttpError);
    }
  });

  it('un refus de la demande de confirmation (numéro invalide) est un échec définitif', async () => {
    const { api, provider } = setup();
    api.failNext.push({ match: /POST \/mtn_open$/, status: 422 });
    expect(await provider.charge(charge)).toEqual({ ok: false, reason: 'Demande de confirmation refusé par le prestataire de paiement' });
  });

  it('une panne passagère pendant l’attente n’annule pas le paiement', async () => {
    const { api, provider } = setup({ waitMs: 100, pollMs: 10 });
    api.afterSend = 'approved';
    api.failNext.push({ match: /GET \/transactions\/\d+$/, status: 503 });
    expect(await provider.charge(charge)).toEqual({ ok: true, providerRef: '100' });
  });
});

describe('FedaPayPaymentProvider.refund / payout', () => {
  const refund = { idempotencyKey: 'refund-1', providerRef: '100', amountXof: 1500, method: 'MTN_MOMO' as const, reference: 'payment-1' };

  const withOrigin = async () => {
    const ctx = setup();
    ctx.api.afterSend = 'approved';
    await ctx.provider.charge(charge);
    ctx.api.calls.length = 0;
    return ctx;
  };

  it('rembourse par un dépôt vers le client de la transaction d’origine', async () => {
    const { api, provider } = await withOrigin();
    api.payoutAfterStart = 'sent';
    expect(await provider.refund(refund)).toEqual({ ok: true, providerRef: 'payout:101' });
    const create = api.calls.find((c) => c.method === 'POST' && c.path === '/payouts')!;
    expect(create.body).toMatchObject({ amount: 1500, currency: { iso: 'XOF' }, mode: 'mtn_open', customer: { id: 1100 }, merchant_reference: 'refund-1' });
    expect(api.calls.some((c) => c.method === 'PUT' && c.path === '/payouts/start')).toBe(true);
  });

  it('sans référence du paiement d’origine : échec net, aucune requête', async () => {
    const { api, provider } = await withOrigin();
    expect(await provider.refund({ ...refund, providerRef: null })).toEqual({ ok: false, reason: 'Référence du paiement d’origine absente' });
    expect(api.calls).toHaveLength(0);
  });

  it('REJEU d’un remboursement : reprend le même dépôt, ne rembourse jamais deux fois', async () => {
    const { api, provider } = await withOrigin();
    api.payoutAfterStart = 'started';
    await expect(provider.refund(refund)).rejects.toBeInstanceOf(ProviderPendingError);
    api.payouts.get(101)!.status = 'sent';
    expect(await provider.refund(refund)).toEqual({ ok: true, providerRef: 'payout:101' });
    expect(api.count('POST', /^\/payouts$/)).toBe(1);
    expect(api.count('PUT', /^\/payouts\/start$/)).toBe(1); // déjà parti : pas de second envoi
  });

  it('un dépôt refusé par l’opérateur est un échec', async () => {
    const { api, provider } = await withOrigin();
    api.payoutAfterStart = 'failed';
    expect(await provider.refund(refund)).toEqual({ ok: false, reason: 'Le dépôt a été refusé par l’opérateur' });
  });

  it('reversement au conducteur : dépôt vers son numéro, opérateur détecté par FedaPay (pas de mode)', async () => {
    const { api, provider } = setup();
    api.payoutAfterStart = 'sent';
    const result = await provider.payout({ idempotencyKey: 'payout-1', amountXof: 2700, phone: '+22961000000', reference: 'payment-1' });
    expect(result).toEqual({ ok: true, providerRef: 'payout:100' });
    const body = api.calls.find((c) => c.method === 'POST' && c.path === '/payouts')!.body as Record<string, unknown>;
    expect(body).toMatchObject({ amount: 2700, currency: { iso: 'XOF' }, customer: { phone_number: { number: '+22961000000', country: 'bj' } }, merchant_reference: 'payout-1' });
    expect(body).not.toHaveProperty('mode');
  });

  it('reversement : rejeu après coupure pendant le démarrage ne crée pas un second dépôt', async () => {
    const { api, provider } = setup();
    api.networkDown = /PUT \/payouts\/start/;
    await expect(provider.payout({ idempotencyKey: 'payout-2', amountXof: 1000, phone: '61000000', reference: 'p' })).rejects.toThrow('ECONNRESET');
    api.networkDown = null;
    api.payoutAfterStart = 'sent';
    expect((await provider.payout({ idempotencyKey: 'payout-2', amountXof: 1000, phone: '61000000', reference: 'p' })).ok).toBe(true);
    expect(api.count('POST', /^\/payouts$/)).toBe(1);
  });
});

describe('outils', () => {
  it('toE164 rattache les numéros sans indicatif au Bénin', () => {
    expect(toE164('97 80 80 80')).toBe('+22997808080');
    expect(toE164('+22997808080')).toBe('+22997808080');
    expect(toE164('0022997808080')).toBe('+22997808080');
    expect(toE164('22997808080')).toBe('+22997808080');
    expect(toE164('(01) 97.80.80.80')).toBe('+2290197808080');
  });

  it('unwrap lit les réponses enveloppées FedaPay', () => {
    expect(unwrap({ 'v1/transaction': { id: 1 } }, 'transaction')).toEqual({ id: 1 });
    expect(unwrap({ 'v1/payouts': [{ id: 2 }] }, 'payout')).toEqual({ id: 2 });
    expect(unwrap({ autre: 1 }, 'transaction')).toBeNull();
    expect(unwrap(null, 'payout')).toBeNull();
  });

  it('le client n’inclut ni la clé ni le chemin complet dans ses erreurs', async () => {
    const client = new FedaPayClient(SECRET, 'sandbox', (async () => ({ ok: false, status: 401, json: async () => ({}) })) as never);
    const error = await client.request('GET', '/transactions/12345').catch((e: Error) => e);
    expect((error as Error).message).toBe('FedaPay GET /transactions/:id : HTTP 401');
    expect((error as Error).message).not.toContain(SECRET);
  });

  it('délai dépassé : message sans la clé', async () => {
    const hang = ((_u: string, init: { signal: AbortSignal }) => new Promise((_r, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('x'), { name: 'AbortError' }))))) as never;
    const client = new FedaPayClient(SECRET, 'live', hang, 20);
    await expect(client.request('POST', '/transactions')).rejects.toThrow('pas de réponse en 20 ms');
  });
});
