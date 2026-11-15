import { PaymentProvider } from './provider';
import { StubPaymentProvider } from './stub.provider';

export type PaymentProviderKind = 'stub' | 'fedapay' | 'mtn' | 'moov' | 'orange';

/**
 * Choisit le connecteur de paiement. « stub » (simulation) et « fedapay » (construit dans payments.module.ts, qui a besoin de la base et de la configuration).
 * Demander un connecteur absent (mtn, moov, orange) fait échouer le démarrage plutôt que de simuler des paiements en silence.
 */
export function createPaymentProvider(kind: PaymentProviderKind): PaymentProvider {
  if (kind === 'stub') return new StubPaymentProvider();
  throw new Error(`Le connecteur de paiement « ${kind} » n'est pas encore implémenté : voir docs/PAIEMENTS.md`);
}
