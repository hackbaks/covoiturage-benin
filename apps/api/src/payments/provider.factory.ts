import { PaymentProvider } from './provider';
import { StubPaymentProvider } from './stub.provider';

export type PaymentProviderKind = 'stub' | 'mtn' | 'moov' | 'orange';

/**
 * Choisit le connecteur de paiement. Seul « stub » existe : les connecteurs Mobile Money réels (MTN MoMo, Moov Money,
 * Orange Money) exigent un contrat et des identifiants chez chaque opérateur (docs/PAIEMENTS.md). Demander un
 * connecteur absent fait échouer le démarrage plutôt que de simuler des paiements en silence.
 */
export function createPaymentProvider(kind: PaymentProviderKind): PaymentProvider {
  if (kind === 'stub') return new StubPaymentProvider();
  throw new Error(`Le connecteur de paiement « ${kind} » n'est pas encore implémenté : voir docs/PAIEMENTS.md`);
}
