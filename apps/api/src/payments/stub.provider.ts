import { checkWebhookSignature } from './connectors/webhook-signature';
import {
  ChargeRequest, OperationKind, PaymentProvider, PayoutRequest, ProviderResult, ProviderStatus, RefundRequest, WebhookInput, WebhookVerification,
} from './provider';

const FAILING_SUFFIX = '0000';
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fournisseur de développement et de test, déterministe : un numéro finissant par « 0000 » est refusé,
 * tout autre est accepté. Idempotent : une même clé renvoie le même résultat sans nouvelle opération.
 * Ne doit JAMAIS servir en production (refusé au démarrage, voir config/env.ts).
 */
export class StubPaymentProvider extends PaymentProvider {
  readonly name: string = 'stub';
  private readonly results = new Map<string, ProviderResult>();
  /** Opérations réellement exécutées (hors rejeu par clé), pour les tests. */
  readonly executed = { charge: 0, refund: 0, payout: 0 };
  /** Simulation de pannes pour les tests : nombre d'appels à faire échouer par opération. */
  readonly failures = { charge: 0, refund: 0, payout: 0 };

  /** Opérations laissées « en attente » (validation du client simulée) ; `settle` leur donne une issue plus tard. */
  private readonly pendingOps = new Map<string, string>();
  /** Nombre de prochains débits à laisser en attente. */
  pendingCharges = 0;
  /** Panne totale de l'opérateur : tout appel lève une exception (résultat inconnu). */
  outage = false;

  constructor(private readonly latencyMs = 0, private readonly webhookSecret?: string) {
    super();
  }

  /** Donne une issue à une opération restée en attente (équivalent du rappel de l'opérateur). */
  settle(kind: OperationKind, idempotencyKey: string, outcome: 'SUCCESS' | 'FAILED') {
    const key = `${kind}:${idempotencyKey}`;
    const ref = this.pendingOps.get(key);
    if (ref === undefined) throw new Error(`Aucune opération en attente pour ${key}`);
    this.pendingOps.delete(key);
    this.results.set(key, outcome === 'SUCCESS' ? { ok: true, providerRef: ref } : { ok: false, reason: 'Refusé par le client (simulation)' });
  }

  async getStatus(kind: OperationKind, idempotencyKey: string): Promise<ProviderStatus> {
    if (this.outage) throw new Error('Opérateur injoignable (simulation)');
    const key = `${kind}:${idempotencyKey}`;
    if (this.pendingOps.has(key)) return { state: 'PENDING' };
    const known = this.results.get(key);
    if (!known) return { state: 'NOT_FOUND' };
    return known.ok ? { state: 'SUCCESS', providerRef: known.providerRef } : { state: 'FAILED', reason: known.reason as string };
  }

  override verifyWebhook(input: WebhookInput): WebhookVerification {
    if (!this.webhookSecret) return { valid: false, reason: 'Webhooks non configurés' };
    const header = input.headers['x-signature'];
    const check = checkWebhookSignature(this.webhookSecret, Array.isArray(header) ? header[0] : header, input.rawBody, input.now);
    if (!check.ok) return { valid: false, reason: check.reason };
    try {
      const body = JSON.parse(input.rawBody.toString('utf8')) as { eventId?: string; kind?: OperationKind; reference?: string };
      if (!body.eventId || !body.reference || !body.kind) return { valid: false, reason: 'Évènement incomplet' };
      return { valid: true, event: { eventId: body.eventId, kind: body.kind, reference: body.reference } };
    } catch {
      return { valid: false, reason: 'Corps illisible' };
    }
  }

  charge(request: ChargeRequest) {
    return this.run('charge', `charge:${request.idempotencyKey}`, request.phone, request.amountXof);
  }

  refund(request: RefundRequest) {
    return this.run('refund', `refund:${request.idempotencyKey}`, '', request.amountXof);
  }

  payout(request: PayoutRequest) {
    return this.run('payout', `payout:${request.idempotencyKey}`, request.phone, request.amountXof);
  }

  private async run(kind: 'charge' | 'refund' | 'payout', key: string, phone: string, amountXof: number): Promise<ProviderResult> {
    if (this.latencyMs) await delay(this.latencyMs);
    if (this.outage) throw new Error('Opérateur injoignable (simulation)');
    const known = this.results.get(key);
    if (known) return known;
    const waiting = this.pendingOps.get(key);
    if (waiting !== undefined) return { ok: false, pending: true, providerRef: waiting, reason: 'En attente de confirmation (simulation)' };
    if (amountXof <= 0) return { ok: false, reason: 'Montant invalide' };
    this.executed[kind]++;
    let result: ProviderResult;
    if (this.failures[kind] > 0) {
      this.failures[kind]--;
      result = { ok: false, reason: 'Fournisseur indisponible (simulation)' };
      return result; // un échec technique n'est pas mémorisé : le rejeu avec la même clé peut réussir
    }
    if (kind === 'charge' && this.pendingCharges > 0 && !phone.endsWith(FAILING_SUFFIX)) {
      this.pendingCharges--;
      const providerRef = `stub-${kind}-${this.executed[kind]}-${Math.abs(hash(key))}`;
      this.pendingOps.set(key, providerRef);
      return { ok: false, pending: true, providerRef, reason: 'En attente de confirmation (simulation)' };
    }
    result = phone.endsWith(FAILING_SUFFIX)
      ? { ok: false, reason: 'Solde insuffisant ou numéro refusé' }
      : { ok: true, providerRef: `stub-${kind}-${this.executed[kind]}-${Math.abs(hash(key))}` };
    this.results.set(key, result);
    return result;
  }
}

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return h;
}
