import type { PaymentMethod } from './constants';

export type ProviderResult = { ok: true; providerRef: string } | { ok: false; reason: string };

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
}

export interface PayoutRequest {
  idempotencyKey: string;
  amountXof: number;
  /** Numéro du conducteur à créditer. */
  phone: string;
  reference: string;
}

/**
 * Contrat d'un connecteur Mobile Money (MTN MoMo, Moov Money, Orange Money). Les trois opérations doivent être
 * idempotentes sur `idempotencyKey`. Une exception levée signifie « résultat inconnu » : l'appelant réessaie
 * avec la MÊME clé. Classe abstraite : sert de jeton d'injection.
 */
export abstract class PaymentProvider {
  abstract readonly name: string;
  abstract charge(request: ChargeRequest): Promise<ProviderResult>;
  abstract refund(request: RefundRequest): Promise<ProviderResult>;
  abstract payout(request: PayoutRequest): Promise<ProviderResult>;
}
