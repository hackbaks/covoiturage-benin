import { ChargeRequest, PaymentProvider, PayoutRequest, ProviderResult, RefundRequest } from './provider';

const FAILING_SUFFIX = '0000';
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Fournisseur de développement et de test, déterministe : un numéro finissant par « 0000 » est refusé,
 * tout autre est accepté. Idempotent : une même clé renvoie le même résultat sans nouvelle opération.
 * Ne doit JAMAIS servir en production (refusé au démarrage, voir config/env.ts).
 */
export class StubPaymentProvider extends PaymentProvider {
  readonly name = 'stub';
  private readonly results = new Map<string, ProviderResult>();
  /** Opérations réellement exécutées (hors rejeu par clé), pour les tests. */
  readonly executed = { charge: 0, refund: 0, payout: 0 };
  /** Simulation de pannes pour les tests : nombre d'appels à faire échouer par opération. */
  readonly failures = { charge: 0, refund: 0, payout: 0 };

  constructor(private readonly latencyMs = 0) {
    super();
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

  /** Le simulé est synchrone : un débit est soit connu (réussi ou refusé), soit jamais reçu. */
  async reconcileCharge(idempotencyKey: string, providerRef: string | null) {
    const known = this.results.get(`charge:${idempotencyKey}`);
    if (!known) return { status: 'absent' as const };
    return known.ok ? { status: 'ok' as const, providerRef: known.providerRef ?? providerRef ?? undefined } : { status: 'failed' as const };
  }

  private async run(kind: 'charge' | 'refund' | 'payout', key: string, phone: string, amountXof: number): Promise<ProviderResult> {
    if (this.latencyMs) await delay(this.latencyMs);
    const known = this.results.get(key);
    if (known) return known;
    if (amountXof <= 0) return { ok: false, reason: 'Montant invalide' };
    this.executed[kind]++;
    let result: ProviderResult;
    if (this.failures[kind] > 0) {
      this.failures[kind]--;
      result = { ok: false, reason: 'Fournisseur indisponible (simulation)' };
      return result; // un échec technique n'est pas mémorisé : le rejeu avec la même clé peut réussir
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
