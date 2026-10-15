import type { PaymentMethod } from './constants';

/**
 * Résultat d'une opération. Trois issues :
 * - succès (`ok: true`) ;
 * - échec définitif (`ok: false`) : l'opérateur a refusé, rien n'a été débité ni versé ;
 * - attente (`ok: false`, `pending: true`) : l'opérateur n'a pas encore tranché (validation du client par USSD, par
 *   exemple). L'issue sera connue par webhook ou par `getStatus`. Une attente n'est JAMAIS un échec.
 * Une exception levée signifie « résultat inconnu » (délai dépassé, panne) : l'appelant réessaie avec la MÊME clé.
 */
export type ProviderResult =
  | { ok: true; providerRef: string; feeXof?: number }
  | { ok: false; reason: string; pending?: false }
  | { ok: false; pending: true; providerRef: string | null; reason: string };

export type PendingResult = Extract<ProviderResult, { pending: true }>;

export function isPending(result: ProviderResult): result is PendingResult {
  return !result.ok && result.pending === true;
}

export interface ChargeRequest {
  /** Clé d'idempotence côté fournisseur : un même appel répété ne débite jamais deux fois. */
  idempotencyKey: string;
  amountXof: number;
  method: PaymentMethod;
  /** Numéro à débiter : transmis au fournisseur seulement, jamais stocké en clair. */
  phone: string;
  reference: string;
}

export interface RefundRequest {
  idempotencyKey: string;
  /** Référence de la transaction d'origine chez le fournisseur. */
  providerRef: string | null;
  amountXof: number;
  method: PaymentMethod;
  reference: string;
  /** Clé d'idempotence du débit d'origine : certains opérateurs rattachent le remboursement à leur référence de débit. */
  chargeIdempotencyKey?: string;
}

export interface PayoutRequest {
  idempotencyKey: string;
  amountXof: number;
  /** Numéro de reversement vérifié du conducteur. */
  phone: string;
  reference: string;
}

export type OperationKind = 'charge' | 'refund' | 'payout';

/** État d'une opération chez l'opérateur, tel que rapporté par `getStatus`. */
export type ProviderStatus =
  | { state: 'SUCCESS'; providerRef: string; amountXof?: number; feeXof?: number }
  | { state: 'FAILED'; reason: string }
  | { state: 'PENDING' }
  /** L'opérateur n'a aucune trace de cette clé : rien n'a été débité. */
  | { state: 'NOT_FOUND' };

/** Évènement de statut reçu par webhook, après vérification d'authenticité. */
export interface WebhookEvent {
  /** Identifiant unique de l'évènement (anti-rejeu : un évènement déjà traité est ignoré). */
  eventId: string;
  kind: OperationKind;
  /** Référence métier transmise à l'opérateur (identifiant du paiement). */
  reference: string;
}

export interface WebhookInput {
  headers: Record<string, string | string[] | undefined>;
  rawBody: Buffer;
  query: Record<string, unknown>;
  now: Date;
}

export type WebhookVerification = { valid: true; event: WebhookEvent } | { valid: false; reason: string };

/** Ligne d'un relevé opérateur (rapprochement quotidien). */
export interface StatementLine {
  kind: OperationKind;
  providerRef: string;
  /** Référence métier (identifiant du paiement) quand l'opérateur la restitue. */
  reference: string | null;
  amountXof: number;
  feeXof: number | null;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  at: Date;
}

/**
 * Contrat d'un connecteur Mobile Money (MTN MoMo, Moov Money, Orange Money ou agrégateur). Les trois opérations sont
 * idempotentes sur `idempotencyKey`, et `getStatus` permet de retrouver leur issue sans les rejouer. Classe abstraite :
 * sert de jeton d'injection.
 */
export abstract class PaymentProvider {
  abstract readonly name: string;
  abstract charge(request: ChargeRequest): Promise<ProviderResult>;
  abstract refund(request: RefundRequest): Promise<ProviderResult>;
  abstract payout(request: PayoutRequest): Promise<ProviderResult>;
  /** Interroge l'opérateur sur une opération déjà émise (rapprochement). Lève une exception si l'opérateur ne répond pas. */
  abstract getStatus(kind: OperationKind, idempotencyKey: string): Promise<ProviderStatus>;

  /** Vérifie l'authenticité d'un webhook. Par défaut, aucun webhook n'est accepté. */
  verifyWebhook(_input: WebhookInput): WebhookVerification {
    return { valid: false, reason: 'Ce fournisseur ne reçoit pas de webhook' };
  }

  /** Relevé opérateur d'une journée, si l'opérateur l'expose par API. `null` : à importer depuis le relevé fourni (CSV). */
  async listStatement(_day: Date): Promise<StatementLine[] | null> {
    return null;
  }
}
