import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { AddressInfo } from 'net';
import { randomUUID } from 'crypto';

/**
 * Bac à sable local reproduisant l'API MTN MoMo (Collection et Disbursement) : jetons Basic → Bearer, en-têtes
 * `X-Reference-Id` / `X-Target-Environment` / `Ocp-Apim-Subscription-Key`, « 202 » à l'émission, « 409 » sur référence
 * déjà utilisée, statuts PENDING / SUCCESSFUL / FAILED avec motifs MTN, rappel `X-Callback-Url`, remboursement partiel.
 * Écrit d'après la documentation publique de l'API (momodeveloper.mtn.com) : il remplace l'opérateur pour développer et
 * tester, il ne prouve pas le comportement du contrat de production (voir docs/PAIEMENTS.md).
 *
 * Scénarios par numéro (derniers chiffres du MSISDN) : …0000 solde insuffisant ; …0002 reste en attente jusqu'à `approve` ;
 * …0003 refusé sur le téléphone ; tout autre : réussi immédiatement.
 */
export type Product = 'collection' | 'disbursement';

export interface SandboxTransaction {
  referenceId: string;
  product: Product;
  kind: 'requesttopay' | 'transfer' | 'refund';
  amount: string;
  currency: string;
  externalId: string;
  msisdn?: string;
  referenceIdToRefund?: string;
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED';
  reason?: string;
  financialTransactionId: string;
  callbackUrl?: string;
  createdAt: Date;
}

export interface SandboxOptions {
  currency?: string;
  targetEnvironment?: string;
  credentials?: Partial<Record<Product, { subscriptionKey: string; apiUser: string; apiKey: string }>>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class MtnSandbox {
  private server?: Server;
  readonly transactions = new Map<string, SandboxTransaction>();
  readonly requests: { method: string; path: string; status: number }[] = [];
  readonly callbacks: { url: string; status: number | 'error' }[] = [];
  /** Panne : toutes les routes répondent 503 (opérateur indisponible). */
  outage = false;
  /** Latence ajoutée à chaque réponse (ms), pour provoquer des dépassements de délai. */
  latencyMs = 0;
  /** Nombre de prochaines réponses à couper net (connexion fermée sans réponse). */
  dropNext = 0;
  /** Nombre de prochaines requêtes traitées normalement dont la réponse est perdue (connexion coupée avant réponse) : cas « débit fait, réponse jamais reçue ». */
  loseReplyNext = 0;
  /** Expiration forcée des jetons (401 au prochain appel authentifié). */
  revokeTokens = false;
  private readonly tokens = new Set<string>();
  readonly currency: string;
  readonly targetEnvironment: string;
  readonly credentials: Record<Product, { subscriptionKey: string; apiUser: string; apiKey: string }>;

  constructor(options: SandboxOptions = {}) {
    this.currency = options.currency ?? 'XOF';
    this.targetEnvironment = options.targetEnvironment ?? 'sandbox';
    this.credentials = {
      collection: options.credentials?.collection ?? { subscriptionKey: 'sandbox-collection-key', apiUser: 'sandbox-collection-user', apiKey: 'sandbox-collection-secret' },
      disbursement: options.credentials?.disbursement ?? { subscriptionKey: 'sandbox-disbursement-key', apiUser: 'sandbox-disbursement-user', apiKey: 'sandbox-disbursement-secret' },
    };
  }

  async start(port = 0): Promise<string> {
    this.server = createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve) => this.server!.listen(port, '127.0.0.1', resolve));
    return `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
  }

  // ----------------------------------------------------------- pilotage (tests)

  /** Le client valide sur son téléphone : la transaction en attente réussit. */
  async approve(referenceId: string): Promise<void> {
    await this.settle(referenceId, 'SUCCESSFUL');
  }

  async fail(referenceId: string, reason = 'NOT_ENOUGH_FUNDS'): Promise<void> {
    await this.settle(referenceId, 'FAILED', reason);
  }

  find(referenceId: string): SandboxTransaction | undefined {
    return this.transactions.get(referenceId);
  }

  all(kind?: SandboxTransaction['kind']): SandboxTransaction[] {
    return [...this.transactions.values()].filter((t) => !kind || t.kind === kind);
  }

  // --------------------------------------------------------------------- HTTP

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://sandbox');
    const body = await readBody(req);
    if (this.dropNext > 0) {
      this.dropNext--;
      req.socket.destroy();
      return;
    }
    if (this.latencyMs) await new Promise((r) => setTimeout(r, this.latencyMs));
    const reply = (status: number, json?: unknown) => {
      this.requests.push({ method: req.method ?? '', path: url.pathname, status });
      if (this.loseReplyNext > 0 && req.method === 'POST' && !url.pathname.includes('/token')) {
        this.loseReplyNext--;
        req.socket.destroy();
        return;
      }
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(json === undefined ? '' : JSON.stringify(json));
    };
    if (this.outage) return reply(503, { code: 'SERVICE_UNAVAILABLE', message: 'Sandbox en panne simulée' });

    const parts = url.pathname.split('/').filter(Boolean); // [product, 'token'] ou [product, version, ressource, (id)]
    const product = parts[0] as Product;
    if (product !== 'collection' && product !== 'disbursement') return reply(404, { code: 'RESOURCE_NOT_FOUND' });
    const creds = this.credentials[product];
    const header = (n: string) => req.headers[n] as string | undefined;
    if (header('ocp-apim-subscription-key') !== creds.subscriptionKey) return reply(401, { message: 'Access denied due to invalid subscription key.' });

    if (parts[1] === 'token' && req.method === 'POST') {
      const basic = Buffer.from(`${creds.apiUser}:${creds.apiKey}`).toString('base64');
      if (header('authorization') !== `Basic ${basic}`) return reply(401, { error: 'unauthorized_client' });
      const token = `tok-${randomUUID()}`;
      this.tokens.add(token);
      return reply(200, { access_token: token, token_type: 'access_token', expires_in: 3600 });
    }

    const bearer = header('authorization')?.replace(/^Bearer /, '');
    if (!bearer || !this.tokens.has(bearer) || this.revokeTokens) {
      this.revokeTokens = false;
      if (bearer) this.tokens.delete(bearer);
      return reply(401, { code: 'ACCESS_DENIED' });
    }
    if (header('x-target-environment') !== this.targetEnvironment) return reply(400, { code: 'NOT_ALLOWED_TARGET_ENVIRONMENT' });

    const [, , resource, id] = parts;
    const kind = resource === 'requesttopay' ? 'requesttopay' : resource === 'transfer' ? 'transfer' : resource === 'refund' ? 'refund' : null;
    if (!kind) return reply(404, { code: 'RESOURCE_NOT_FOUND' });

    if (req.method === 'GET' && id) {
      const tx = this.transactions.get(id);
      if (!tx || tx.product !== product || tx.kind !== kind) return reply(404, { code: 'RESOURCE_NOT_FOUND', message: 'Requested resource was not found.' });
      return reply(200, this.render(tx));
    }
    if (req.method === 'POST' && !id) return this.create(product, kind, header, body, reply);
    return reply(405, { code: 'METHOD_NOT_ALLOWED' });
  }

  private async create(product: Product, kind: SandboxTransaction['kind'], header: (n: string) => string | undefined, raw: string, reply: (s: number, j?: unknown) => void) {
    const referenceId = header('x-reference-id') ?? '';
    if (!UUID.test(referenceId)) return reply(400, { code: 'INVALID_REFERENCE_ID', message: 'X-Reference-Id doit être un UUID' });
    let body: Record<string, any>;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply(400, { code: 'INVALID_REQUEST' });
    }
    if (this.transactions.has(referenceId)) return reply(409, { code: 'RESOURCE_ALREADY_EXIST', message: 'Duplicate reference id' });
    if (!/^\d+(\.\d+)?$/.test(String(body.amount)) || Number(body.amount) <= 0) return reply(400, { code: 'INVALID_AMOUNT' });
    if (body.currency !== this.currency) return reply(400, { code: 'INVALID_CURRENCY', message: `Devise attendue : ${this.currency}` });

    const msisdn: string | undefined = body.payer?.partyId ?? body.payee?.partyId;
    const tx: SandboxTransaction = {
      referenceId, product, kind, amount: String(body.amount), currency: body.currency, externalId: String(body.externalId ?? ''), msisdn,
      status: 'PENDING', financialTransactionId: String(Math.floor(1e9 + Math.random() * 9e9)),
      callbackUrl: header('x-callback-url'), createdAt: new Date(),
    };
    if (kind === 'refund') {
      const original = this.transactions.get(String(body.referenceIdToRefund ?? ''));
      if (!original || original.kind !== 'requesttopay' || original.status !== 'SUCCESSFUL') return reply(400, { code: 'RESOURCE_NOT_FOUND', message: 'Transaction à rembourser introuvable ou non réussie' });
      const refunded = this.all('refund').filter((r) => r.referenceIdToRefund === original.referenceId && r.status !== 'FAILED').reduce((n, r) => n + Number(r.amount), 0);
      if (refunded + Number(tx.amount) > Number(original.amount)) return reply(400, { code: 'REFUND_EXCEEDS_ORIGINAL', message: 'Le cumul des remboursements dépasse le débit' });
      tx.referenceIdToRefund = original.referenceId;
      tx.msisdn = original.msisdn;
    } else if (!msisdn || !/^\d{8,15}$/.test(msisdn)) {
      return reply(400, { code: 'PAYER_NOT_FOUND', message: 'Numéro invalide' });
    }
    this.transactions.set(referenceId, tx);
    reply(202);

    // Scénario selon le numéro, appliqué après la réponse (le traitement MTN est asynchrone).
    const tail = (msisdn ?? '').slice(-4);
    if (tail === '0000') setImmediate(() => void this.settle(referenceId, 'FAILED', 'NOT_ENOUGH_FUNDS'));
    else if (tail === '0003') setImmediate(() => void this.settle(referenceId, 'FAILED', 'APPROVAL_REJECTED'));
    else if (tail !== '0002') setImmediate(() => void this.settle(referenceId, 'SUCCESSFUL'));
  }

  private render(tx: SandboxTransaction) {
    const party = tx.msisdn ? { partyIdType: 'MSISDN', partyId: tx.msisdn } : undefined;
    return {
      amount: tx.amount, currency: tx.currency, externalId: tx.externalId, status: tx.status,
      ...(tx.kind === 'requesttopay' ? { payer: party } : tx.kind === 'transfer' ? { payee: party } : { payer: party }),
      ...(tx.status === 'SUCCESSFUL' ? { financialTransactionId: tx.financialTransactionId } : {}),
      ...(tx.status === 'FAILED' ? { reason: tx.reason } : {}),
    };
  }

  private async settle(referenceId: string, status: 'SUCCESSFUL' | 'FAILED', reason?: string) {
    const tx = this.transactions.get(referenceId);
    if (!tx) throw new Error(`Transaction ${referenceId} inconnue du bac à sable`);
    if (tx.status !== 'PENDING') return;
    tx.status = status;
    tx.reason = reason;
    if (!tx.callbackUrl) return;
    try {
      const res = await fetch(tx.callbackUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.render(tx)),
      });
      this.callbacks.push({ url: tx.callbackUrl, status: res.status });
    } catch {
      this.callbacks.push({ url: tx.callbackUrl, status: 'error' });
    }
  }
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}
