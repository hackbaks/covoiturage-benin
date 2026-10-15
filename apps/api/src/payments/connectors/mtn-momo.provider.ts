import { Logger } from '@nestjs/common';
import {
  ChargeRequest, OperationKind, PaymentProvider, PayoutRequest, ProviderResult, ProviderStatus, RefundRequest,
  WebhookInput, WebhookVerification,
} from '../provider';
import { FetchLike, HttpReply, requestJson, toMsisdn, uuidFromKey } from './operator-http';
import { bodyFingerprint, checkCallbackToken } from './webhook-signature';

export interface MtnMomoConfig {
  /** `https://sandbox.momodeveloper.mtn.com` en bac à sable ; URL de production fournie par MTN après contrat. */
  baseUrl: string;
  /** `sandbox` en bac à sable ; identifiant d'environnement de production (ex. `mtnbenin`) fourni par MTN. */
  targetEnvironment: string;
  /** `XOF` en production ; le bac à sable MTN n'accepte que `EUR`. */
  currency: string;
  collection: MtnProductCredentials;
  disbursement: MtnProductCredentials;
  /** URL publique de rappel (webhook) ; absente : on ne compte que sur l'interrogation du statut. */
  callbackUrl?: string;
  /** Jeton ajouté à l'URL de rappel (voir `callbackToken`). */
  callbackToken?: string;
  /** Secret de vérification des rappels : présent si `callbackUrl` est défini. */
  webhookSecret?: string;
  /** Délai maximal d'un appel HTTP. */
  timeoutMs?: number;
  /** Attente maximale de la validation du client (USSD) avant de répondre « en attente ». */
  chargeWaitMs?: number;
  pollStepMs?: number;
}

export interface MtnProductCredentials {
  subscriptionKey: string;
  apiUser: string;
  apiKey: string;
}

type Product = 'collection' | 'disbursement';

/** Motifs d'échec documentés par MTN (API MoMo), traduits pour l'utilisateur. Le détail brut reste dans les journaux. */
const REASONS: Record<string, string> = {
  NOT_ENOUGH_FUNDS: 'Solde insuffisant sur le compte Mobile Money',
  PAYER_LIMIT_REACHED: "Plafond de transactions atteint sur le compte Mobile Money",
  PAYER_NOT_FOUND: "Ce numéro n'a pas de compte MTN Mobile Money",
  PAYEE_NOT_ALLOWED_TO_RECEIVE: 'Le compte à créditer ne peut pas recevoir ce montant',
  NOT_ALLOWED: 'Opération non autorisée sur ce compte',
  APPROVAL_REJECTED: 'Paiement refusé sur le téléphone',
  EXPIRED: "Le paiement n'a pas été validé à temps sur le téléphone",
  TRANSACTION_CANCELED: 'Paiement annulé',
  RESOURCE_NOT_FOUND: 'Compte introuvable',
  SERVICE_UNAVAILABLE: 'Service MTN momentanément indisponible',
  INTERNAL_PROCESSING_ERROR: 'Erreur de traitement chez MTN',
  COULD_NOT_PERFORM_TRANSACTION: "MTN n'a pas pu effectuer la transaction",
};

function reasonOf(json: Record<string, unknown> | null): string {
  const raw = json?.reason;
  const code = typeof raw === 'string' ? raw : typeof raw === 'object' && raw ? String((raw as { code?: unknown }).code ?? '') : '';
  return REASONS[code] ?? (code ? `Paiement refusé (${code})` : 'Paiement refusé par MTN');
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Connecteur MTN MoMo (API Collection pour les débits et remboursements, API Disbursement pour les reversements).
 * Idempotence : l'en-tête `X-Reference-Id` est un UUID dérivé de la clé d'idempotence ; un rejeu reçoit « 409 » et le
 * connecteur lit alors l'état de l'opération au lieu de la recréer. Le débit est asynchrone (le client valide sur son
 * téléphone) : le connecteur attend `chargeWaitMs` puis rend la main en « attente » ; l'issue est apportée par le
 * rappel ou par `getStatus`. Un rappel n'est jamais cru sur parole : le statut est relu auprès de MTN.
 */
export class MtnMomoProvider extends PaymentProvider {
  readonly name = 'mtn';
  private readonly logger = new Logger(MtnMomoProvider.name);
  private readonly tokens = new Map<Product, { value: string; expiresAt: number }>();
  private readonly timeoutMs: number;
  private readonly chargeWaitMs: number;
  private readonly pollStepMs: number;

  constructor(private readonly config: MtnMomoConfig, private readonly fetchImpl: FetchLike = fetch as unknown as FetchLike) {
    super();
    this.timeoutMs = config.timeoutMs ?? 15_000;
    this.chargeWaitMs = config.chargeWaitMs ?? 45_000;
    this.pollStepMs = config.pollStepMs ?? 3_000;
  }

  // ------------------------------------------------------------------ opérations

  async charge(request: ChargeRequest): Promise<ProviderResult> {
    const ref = uuidFromKey(`charge:${request.idempotencyKey}`);
    const created = await this.send('collection', 'POST', '/collection/v1_0/requesttopay', ref, {
      amount: String(request.amountXof),
      currency: this.config.currency,
      externalId: request.reference,
      payer: { partyIdType: 'MSISDN', partyId: toMsisdn(request.phone) },
      payerMessage: 'Covoiturage Bénin',
      payeeNote: `Réservation ${request.reference.slice(0, 8)}`,
    }, 'charge');
    if (created) return created;
    return this.waitForOutcome('charge', ref, this.chargeWaitMs);
  }

  async refund(request: RefundRequest): Promise<ProviderResult> {
    if (!request.chargeIdempotencyKey) return { ok: false, reason: 'Remboursement impossible : référence du débit d’origine absente' };
    const ref = uuidFromKey(`refund:${request.idempotencyKey}`);
    const created = await this.send('collection', 'POST', '/collection/v2_0/refund', ref, {
      amount: String(request.amountXof),
      currency: this.config.currency,
      externalId: request.reference,
      payerMessage: 'Remboursement Covoiturage Bénin',
      payeeNote: `Remboursement ${request.reference.slice(0, 8)}`,
      referenceIdToRefund: uuidFromKey(`charge:${request.chargeIdempotencyKey}`),
    }, 'refund');
    if (created) return created;
    return this.waitForOutcome('refund', ref, this.pollStepMs * 3);
  }

  async payout(request: PayoutRequest): Promise<ProviderResult> {
    const ref = uuidFromKey(`payout:${request.idempotencyKey}`);
    const created = await this.send('disbursement', 'POST', '/disbursement/v1_0/transfer', ref, {
      amount: String(request.amountXof),
      currency: this.config.currency,
      externalId: request.reference,
      payee: { partyIdType: 'MSISDN', partyId: toMsisdn(request.phone) },
      payerMessage: 'Reversement Covoiturage Bénin',
      payeeNote: `Reversement ${request.reference.slice(0, 8)}`,
    }, 'payout');
    if (created) return created;
    return this.waitForOutcome('payout', ref, this.pollStepMs * 3);
  }

  async getStatus(kind: OperationKind, idempotencyKey: string): Promise<ProviderStatus> {
    return this.statusOf(kind, uuidFromKey(`${kind}:${idempotencyKey}`));
  }

  // -------------------------------------------------------------------- webhook

  /**
   * MTN ne signe pas ses rappels : l'URL de rappel que nous lui transmettons porte un jeton secret, comparé ici à temps
   * constant. Le contenu du rappel sert seulement à retrouver le paiement (`externalId`) ; l'issue est relue par `getStatus`.
   */
  override verifyWebhook(input: WebhookInput): WebhookVerification {
    if (!this.config.webhookSecret) return { valid: false, reason: 'Rappels MTN non configurés' };
    if (!checkCallbackToken(this.config.webhookSecret, this.name, input.query.token)) return { valid: false, reason: 'Jeton de rappel invalide' };
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(input.rawBody.toString('utf8'));
    } catch {
      return { valid: false, reason: 'Corps de rappel illisible' };
    }
    const reference = typeof body.externalId === 'string' ? body.externalId : '';
    if (!reference) return { valid: false, reason: 'Référence absente du rappel' };
    const kind = input.query.kind === 'refund' || input.query.kind === 'payout' ? input.query.kind : 'charge';
    return { valid: true, event: { eventId: bodyFingerprint(input.rawBody), kind, reference } };
  }

  // ------------------------------------------------------------------- interne

  /** Émet la demande. `null` : demande acceptée (ou déjà connue), l'issue reste à lire ; sinon résultat définitif. */
  private async send(product: Product, method: 'POST', path: string, ref: string, body: unknown, kind: OperationKind): Promise<ProviderResult | null> {
    const reply = await this.call(product, method, path, body, { 'X-Reference-Id': ref, ...this.callbackHeader(kind) });
    if (reply.status === 202 || reply.status === 200 || reply.status === 201) return null;
    // 409 : cette référence existe déjà (rejeu avec la même clé) : on lit son état, on ne recrée rien.
    if (reply.status === 409) return null;
    if (reply.status >= 500 || reply.status === 429) throw new Error(`MTN ${path} : HTTP ${reply.status}`);
    this.logger.warn(`MTN ${path} refusé : HTTP ${reply.status} ${JSON.stringify(reply.json ?? {})}`);
    if (reply.status === 400) return { ok: false, reason: 'Numéro ou montant refusé par MTN' };
    if (reply.status === 401 || reply.status === 403) throw new Error(`MTN ${path} : authentification refusée (HTTP ${reply.status})`);
    return { ok: false, reason: 'Paiement refusé par MTN' };
  }

  private callbackHeader(kind: OperationKind): Record<string, string> {
    if (!this.config.callbackUrl || !this.config.callbackToken) return {};
    const sep = this.config.callbackUrl.includes('?') ? '&' : '?';
    return { 'X-Callback-Url': `${this.config.callbackUrl}${sep}token=${this.config.callbackToken}&kind=${kind}` };
  }

  private async waitForOutcome(kind: OperationKind, ref: string, waitMs: number): Promise<ProviderResult> {
    const deadline = Date.now() + waitMs;
    for (;;) {
      const status = await this.statusOf(kind, ref);
      if (status.state === 'SUCCESS') return { ok: true, providerRef: status.providerRef, feeXof: status.feeXof };
      if (status.state === 'FAILED') return { ok: false, reason: status.reason };
      const remaining = deadline - Date.now();
      if (remaining <= 0) return { ok: false, pending: true, providerRef: ref, reason: 'En attente de confirmation de l’opérateur' };
      await sleep(Math.min(this.pollStepMs, remaining));
    }
  }

  private async statusOf(kind: OperationKind, ref: string): Promise<ProviderStatus> {
    const [product, path] =
      kind === 'charge' ? (['collection', `/collection/v1_0/requesttopay/${ref}`] as const)
      : kind === 'refund' ? (['collection', `/collection/v2_0/refund/${ref}`] as const)
      : (['disbursement', `/disbursement/v1_0/transfer/${ref}`] as const);
    const reply = await this.call(product, 'GET', path);
    if (reply.status === 404) return { state: 'NOT_FOUND' };
    if (reply.status >= 400) throw new Error(`MTN statut ${kind} : HTTP ${reply.status}`);
    const state = String(reply.json?.status ?? '').toUpperCase();
    if (state === 'SUCCESSFUL') {
      const amount = Number(reply.json?.amount);
      return {
        state: 'SUCCESS',
        providerRef: String(reply.json?.financialTransactionId ?? ref),
        amountXof: Number.isFinite(amount) ? Math.round(amount) : undefined,
      };
    }
    if (state === 'FAILED') return { state: 'FAILED', reason: reasonOf(reply.json) };
    if (state === 'PENDING') return { state: 'PENDING' };
    // Statut inconnu : on ne conclut ni à un succès ni à un échec.
    throw new Error(`MTN statut ${kind} : valeur inattendue « ${state || 'vide'} »`);
  }

  private async call(product: Product, method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<HttpReply> {
    const creds = this.config[product];
    const send = async (token: string) =>
      requestJson(this.fetchImpl, `${this.config.baseUrl}${path}`, {
        method,
        body,
        timeoutMs: this.timeoutMs,
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Target-Environment': this.config.targetEnvironment,
          'Ocp-Apim-Subscription-Key': creds.subscriptionKey,
          ...extra,
        },
      });
    let reply = await send(await this.token(product));
    if (reply.status === 401) {
      // Jeton révoqué avant son expiration : un seul renouvellement.
      this.tokens.delete(product);
      reply = await send(await this.token(product));
    }
    return reply;
  }

  private async token(product: Product): Promise<string> {
    const cached = this.tokens.get(product);
    if (cached && cached.expiresAt > Date.now() + 30_000) return cached.value;
    const creds = this.config[product];
    const reply = await requestJson(this.fetchImpl, `${this.config.baseUrl}/${product}/token/`, {
      method: 'POST',
      timeoutMs: this.timeoutMs,
      headers: {
        Authorization: `Basic ${Buffer.from(`${creds.apiUser}:${creds.apiKey}`).toString('base64')}`,
        'Ocp-Apim-Subscription-Key': creds.subscriptionKey,
      },
    });
    const value = reply.json?.access_token;
    if (reply.status !== 200 || typeof value !== 'string') throw new Error(`MTN jeton ${product} : HTTP ${reply.status}`);
    this.tokens.set(product, { value, expiresAt: Date.now() + Number(reply.json?.expires_in ?? 3600) * 1000 });
    return value;
  }
}
