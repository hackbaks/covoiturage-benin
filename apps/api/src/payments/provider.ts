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
  /**
   * Où en est un débit dont le résultat est inconnu ou en attente (client qui n'a pas encore confirmé, appel interrompu, webhook) ?
   * `ok` : débité ; `failed` : refusé ou annulé ; `pending` : pas encore de décision ; `absent` : le fournisseur n'a jamais reçu ce débit
   * (aucun argent n'a pu être pris). `providerRef` est la référence chez le fournisseur si elle est connue. Ne modifie rien.
   */
  abstract reconcileCharge(idempotencyKey: string, providerRef: string | null): Promise<{ status: 'ok' | 'failed' | 'pending' | 'absent'; providerRef?: string }>;
  abstract charge(request: ChargeRequest): Promise<ProviderResult>;
  abstract refund(request: RefundRequest): Promise<ProviderResult>;
  abstract payout(request: PayoutRequest): Promise<ProviderResult>;
}

/**
 * Le fournisseur a bien reçu l'opération mais n'a pas (encore) rendu de décision (ex. Mobile Money : le client n'a pas encore
 * confirmé sur son téléphone). Ce n'est NI un succès NI un échec : l'appelant ne doit surtout pas marquer l'opération comme
 * échouée (le client pourrait confirmer ensuite et être débité sans réservation). `providerRef` identifie l'opération chez le fournisseur.
 */
export class ProviderPendingError extends Error {
  constructor(readonly providerRef: string, message = "Le fournisseur n'a pas encore confirmé l'opération") {
    super(message);
    this.name = 'ProviderPendingError';
  }
}
