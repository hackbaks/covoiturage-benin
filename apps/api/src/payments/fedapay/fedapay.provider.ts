import { Logger } from '@nestjs/common';
import type { PaymentMethod } from '../constants';
import { ChargeRequest, PaymentProvider, PayoutRequest, ProviderPendingError, ProviderResult, RefundRequest } from '../provider';
import { FedaPayClient, FedaPayHttpError, unwrap } from './fedapay.client';

/** Mémoire durable « clé d'idempotence → objet FedaPay » : FedaPay n'a pas d'en-tête d'idempotence, c'est donc à nous de ne jamais créer deux fois le même débit, remboursement ou reversement. */
export interface OperationStore {
  get(key: string): Promise<string | null>;
  /** Idempotent : une clé déjà enregistrée n'est pas modifiée. */
  save(key: string, kind: 'CHARGE' | 'REFUND' | 'PAYOUT', providerId: string): Promise<void>;
}

export interface FedaPayOptions {
  /** Attente maximale de la décision de FedaPay dans un même appel (le client confirme sur son téléphone). */
  waitMs?: number;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

/** Modes « sans redirection » du Bénin (docs.fedapay.com/fr/payment-methods) : MTN = mtn_open, Moov = moov. Orange Money n'y figure pas. */
export const FEDAPAY_MODES: Partial<Record<PaymentMethod, string>> = { MTN_MOMO: 'mtn_open', MOOV_MONEY: 'moov' };

const TX_PAID = new Set(['approved', 'transferred', 'refunded', 'approved_partially_refunded', 'transferred_partially_refunded']);
const TX_FAILED = new Set(['declined', 'canceled']);
const PAYOUT_SENT = new Set(['sent']);
const PAYOUT_FAILED = new Set(['failed']);

/** Numéro au format international attendu par FedaPay (« +22997808080 », pays « bj »). Les numéros sans indicatif sont rattachés au Bénin. */
export function toE164(phone: string): string {
  const digits = phone.replace(/[\s.\-()]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  if (digits.startsWith('229')) return `+${digits}`;
  return `+229${digits}`;
}

const asString = (v: unknown): string | null => (typeof v === 'number' || (typeof v === 'string' && v !== '') ? String(v) : null);

/**
 * Connecteur FedaPay (Mobile Money Bénin : MTN, Moov). Contrat relevé dans la documentation et le SDK officiel (voir fedapay.client.ts).
 *
 * Paiement : création de la transaction, jeton, demande de confirmation sur le téléphone du client (« paiement sans redirection »),
 * puis relecture du statut jusqu'à une décision. Sans décision dans le délai : `ProviderPendingError` (le client peut encore
 * confirmer ; ce n'est PAS un échec). Reversements et remboursements : « dépôts » FedaPay vers le téléphone du bénéficiaire.
 *
 * Idempotence : chaque objet créé chez FedaPay est mémorisé sous la clé d'idempotence ; un rejeu REPREND l'objet existant au lieu d'en créer un autre.
 * Limite connue : si le processus s'arrête entre la réponse de FedaPay et l'enregistrement de la clé, un rejeu crée un second objet
 * (la clé figure dans `custom_metadata` / `merchant_reference` pour le retrouver au rapprochement).
 *
 * À VALIDER EN SANDBOX avant toute mise en service réelle : aucune requête n'a été envoyée à FedaPay au moment de l'écriture.
 */
export class FedaPayPaymentProvider extends PaymentProvider {
  readonly name = 'fedapay';
  private readonly logger = new Logger('FedaPay');
  private readonly waitMs: number;
  private readonly pollMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(private readonly client: FedaPayClient, private readonly store: OperationStore, options: FedaPayOptions = {}) {
    super();
    this.waitMs = options.waitMs ?? 10_000; // doit rester sous le délai du relais web (20 s) : au-delà, le client reçoit « en attente » et suit le paiement
    this.pollMs = options.pollMs ?? 3_000;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  }

  // ------------------------------------------------------------------ paiement

  async charge(request: ChargeRequest): Promise<ProviderResult> {
    const mode = FEDAPAY_MODES[request.method];
    if (!mode) return { ok: false, reason: 'Ce moyen de paiement n’est pas disponible' };
    const phone = toE164(request.phone);
    const key = `charge:${request.idempotencyKey}`;

    let transactionId = await this.store.get(key);
    if (!transactionId) {
      try {
        const created = unwrap<{ id?: unknown }>(
          await this.client.request('POST', '/transactions', {
            description: `Réservation covoiturage ${request.reference}`,
            amount: request.amountXof,
            currency: { iso: 'XOF' },
            custom_metadata: { payment_id: request.reference, idempotency_key: request.idempotencyKey },
            customer: { firstname: 'Passager', lastname: 'Covoiturage', phone_number: { number: phone, country: 'bj' } },
          }),
          'transaction',
        );
        transactionId = asString(created?.id);
      } catch (e) {
        if (e instanceof FedaPayHttpError && e.isRejection) return this.rejected('Paiement', e);
        throw e;
      }
      if (!transactionId) throw new Error('FedaPay : réponse sans identifiant de transaction');
      await this.store.save(key, 'CHARGE', transactionId);
    }

    try {
      const token = (await this.client.request<{ token?: unknown }>('POST', `/transactions/${transactionId}/token`)).token;
      if (typeof token !== 'string' || !token) throw new Error('FedaPay : réponse sans jeton de paiement');
      await this.client.request('POST', `/${mode}`, { token, phone_number: { number: phone, country: 'bj' } });
    } catch (e) {
      if (e instanceof FedaPayHttpError && e.isRejection) return this.rejected('Demande de confirmation', e);
      throw e;
    }

    const decision = await this.waitFor(async () => {
      const tx = unwrap<{ status?: string }>(await this.client.request('GET', `/transactions/${transactionId}`), 'transaction');
      const status = tx?.status ?? '';
      if (TX_PAID.has(status)) return 'ok';
      if (TX_FAILED.has(status)) return 'failed';
      return 'pending';
    });
    if (decision === 'ok') return { ok: true, providerRef: transactionId };
    if (decision === 'failed') return { ok: false, reason: 'Paiement refusé ou annulé' };
    throw new ProviderPendingError(transactionId);
  }

  /** Relit l'état d'un débit chez FedaPay (rapprochement, webhook). La clé retrouve la transaction même si la référence n'a pas été enregistrée côté application. */
  async reconcileCharge(idempotencyKey: string, providerRef: string | null) {
    const transactionId = providerRef ?? (await this.store.get(`charge:${idempotencyKey}`));
    if (!transactionId) return { status: 'absent' as const };
    const tx = unwrap<{ status?: string }>(await this.client.request('GET', `/transactions/${transactionId}`), 'transaction');
    const status = tx?.status ?? '';
    if (TX_PAID.has(status)) return { status: 'ok' as const, providerRef: transactionId };
    if (TX_FAILED.has(status)) return { status: 'failed' as const, providerRef: transactionId };
    return { status: 'pending' as const, providerRef: transactionId };
  }

  // ------------------------------------------------- remboursement et reversement

  /**
   * Remboursement = dépôt du montant vers le client qui a payé (la documentation ne décrit pas d'API de remboursement : le bouton
   * « Rembourser » du tableau de bord est limité à MTN). Le bénéficiaire est le client de la transaction d'origine (`customer_id`).
   */
  async refund(request: RefundRequest): Promise<ProviderResult> {
    if (!request.providerRef) return { ok: false, reason: 'Référence du paiement d’origine absente' };
    const origin = request.providerRef;
    return this.sendPayout(`refund:${request.idempotencyKey}`, 'REFUND', async () => {
      const tx = unwrap<{ customer_id?: unknown; mode?: unknown }>(await this.client.request('GET', `/transactions/${origin}`), 'transaction');
      const customerId = asString(tx?.customer_id);
      if (!customerId) throw new Error('FedaPay : la transaction d’origine n’a pas de client');
      const mode = FEDAPAY_MODES[request.method] ?? (typeof tx?.mode === 'string' ? tx.mode : undefined);
      return { amount: request.amountXof, currency: { iso: 'XOF' }, ...(mode ? { mode } : {}), customer: { id: Number(customerId) }, description: `Remboursement ${request.reference}`, merchant_reference: request.idempotencyKey, custom_metadata: { refund_of_transaction: origin, payment_id: request.reference } };
    });
  }

  /** Reversement au conducteur : dépôt vers son numéro. L'opérateur est détecté par FedaPay (mode omis, comme le permet la documentation). */
  async payout(request: PayoutRequest): Promise<ProviderResult> {
    return this.sendPayout(`payout:${request.idempotencyKey}`, 'PAYOUT', async () => ({
      amount: request.amountXof,
      currency: { iso: 'XOF' },
      description: `Reversement conducteur ${request.reference}`,
      merchant_reference: request.idempotencyKey,
      custom_metadata: { payment_id: request.reference },
      customer: { firstname: 'Conducteur', lastname: 'Covoiturage', phone_number: { number: toE164(request.phone), country: 'bj' } },
    }));
  }

  /** Crée (une seule fois), démarre puis suit un dépôt FedaPay. */
  private async sendPayout(storeKey: string, kind: 'REFUND' | 'PAYOUT', build: () => Promise<Record<string, unknown>>): Promise<ProviderResult> {
    let payoutId = await this.store.get(storeKey);
    if (!payoutId) {
      try {
        const created = unwrap<{ id?: unknown }>(await this.client.request('POST', '/payouts', await build()), 'payout');
        payoutId = asString(created?.id);
      } catch (e) {
        if (e instanceof FedaPayHttpError && e.isRejection) return this.rejected(kind === 'REFUND' ? 'Remboursement' : 'Reversement', e);
        throw e;
      }
      if (!payoutId) throw new Error('FedaPay : réponse sans identifiant de dépôt');
      await this.store.save(storeKey, kind, payoutId);
    }
    const ref = `payout:${payoutId}`;

    // Démarrage : l'envoi d'un dépôt déjà parti est sans effet côté FedaPay (statut déjà « started » ou « sent »).
    let known: string | undefined = await this.payoutStatus(payoutId);
    if (known === 'pending' || known === 'scheduled') {
      try {
        const started = unwrap<{ status?: string }>(await this.client.request('PUT', '/payouts/start', { payouts: [{ id: Number(payoutId) }] }), 'payout');
        known = started?.status ?? known;
      } catch (e) {
        if (e instanceof FedaPayHttpError && e.isRejection) return this.rejected(kind === 'REFUND' ? 'Remboursement' : 'Reversement', e);
        throw e;
      }
    }

    const id = payoutId;
    const decision = await this.waitFor(async () => {
      const s = known ?? (await this.payoutStatus(id));
      known = undefined;
      if (PAYOUT_SENT.has(s)) return 'ok';
      if (PAYOUT_FAILED.has(s)) return 'failed';
      return 'pending';
    });
    if (decision === 'ok') return { ok: true, providerRef: ref };
    if (decision === 'failed') return { ok: false, reason: 'Le dépôt a été refusé par l’opérateur' };
    throw new ProviderPendingError(ref);
  }

  private async payoutStatus(payoutId: string): Promise<string> {
    const payout = unwrap<{ status?: string }>(await this.client.request('GET', `/payouts/${payoutId}`), 'payout');
    return payout?.status ?? '';
  }

  // ------------------------------------------------------------------- outils

  /** Relit jusqu'à une décision ou jusqu'au délai ; une erreur réseau pendant l'attente n'annule rien (résultat inconnu : on réessaie). */
  private async waitFor(check: () => Promise<'ok' | 'failed' | 'pending'>): Promise<'ok' | 'failed' | 'pending'> {
    const deadline = Date.now() + this.waitMs;
    for (;;) {
      try {
        const decision = await check();
        if (decision !== 'pending') return decision;
      } catch (e) {
        if (e instanceof FedaPayHttpError && e.isRejection) throw e;
        this.logger.warn(`Relecture du statut : ${(e as Error).message}`);
      }
      if (Date.now() + this.pollMs > deadline) return 'pending';
      await this.sleep(this.pollMs);
    }
  }

  private rejected(what: string, e: FedaPayHttpError): ProviderResult {
    this.logger.warn(`${what} refusé par FedaPay (${e.message})`);
    return { ok: false, reason: `${what} refusé par le prestataire de paiement` };
  }
}
