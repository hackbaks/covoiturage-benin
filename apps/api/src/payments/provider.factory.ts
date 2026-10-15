import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { MtnMomoProvider } from './connectors/mtn-momo.provider';
import { callbackToken } from './connectors/webhook-signature';
import { PaymentProvider } from './provider';
import { StubPaymentProvider } from './stub.provider';

export type PaymentProviderKind = Env['PAYMENT_PROVIDER'];
export type PaymentConfig = Pick<
  Env,
  | 'PAYMENT_PROVIDER' | 'PAYMENT_WEBHOOK_SECRET' | 'PAYMENT_CHARGE_WAIT_MS' | 'PUBLIC_BASE_URL' | 'MTN_BASE_URL' | 'MTN_TARGET_ENVIRONMENT' | 'MTN_CURRENCY'
  | 'MTN_COLLECTION_SUBSCRIPTION_KEY' | 'MTN_COLLECTION_API_USER' | 'MTN_COLLECTION_API_KEY'
  | 'MTN_DISBURSEMENT_SUBSCRIPTION_KEY' | 'MTN_DISBURSEMENT_API_USER' | 'MTN_DISBURSEMENT_API_KEY'
>;

/**
 * Choisit le connecteur de paiement. « stub » (simulation) et « mtn » (MTN MoMo, API Collection/Disbursement) existent.
 * Moov Money et Orange Money exigent un contrat et une documentation d'API que la plateforme n'a pas encore : demander
 * un connecteur absent fait échouer le démarrage plutôt que de simuler des paiements en silence (docs/PAIEMENTS.md).
 */
export function createPaymentProvider(config: PaymentConfig): PaymentProvider {
  switch (config.PAYMENT_PROVIDER) {
    case 'stub':
      return new StubPaymentProvider(0, config.PAYMENT_WEBHOOK_SECRET);
    case 'mtn': {
      const need = (v: string | undefined, name: string) => {
        if (!v) throw new Error(`Variable ${name} requise pour le connecteur MTN`);
        return v;
      };
      const secret = need(config.PAYMENT_WEBHOOK_SECRET, 'PAYMENT_WEBHOOK_SECRET');
      return new MtnMomoProvider({
        baseUrl: need(config.MTN_BASE_URL, 'MTN_BASE_URL').replace(/\/$/, ''),
        targetEnvironment: need(config.MTN_TARGET_ENVIRONMENT, 'MTN_TARGET_ENVIRONMENT'),
        currency: config.MTN_CURRENCY,
        collection: {
          subscriptionKey: need(config.MTN_COLLECTION_SUBSCRIPTION_KEY, 'MTN_COLLECTION_SUBSCRIPTION_KEY'),
          apiUser: need(config.MTN_COLLECTION_API_USER, 'MTN_COLLECTION_API_USER'),
          apiKey: need(config.MTN_COLLECTION_API_KEY, 'MTN_COLLECTION_API_KEY'),
        },
        disbursement: {
          subscriptionKey: need(config.MTN_DISBURSEMENT_SUBSCRIPTION_KEY, 'MTN_DISBURSEMENT_SUBSCRIPTION_KEY'),
          apiUser: need(config.MTN_DISBURSEMENT_API_USER, 'MTN_DISBURSEMENT_API_USER'),
          apiKey: need(config.MTN_DISBURSEMENT_API_KEY, 'MTN_DISBURSEMENT_API_KEY'),
        },
        callbackUrl: `${config.PUBLIC_BASE_URL.replace(/\/$/, '')}/api/v1/payments/webhooks/mtn`,
        callbackToken: callbackToken(secret, 'mtn'),
        webhookSecret: secret,
        chargeWaitMs: config.PAYMENT_CHARGE_WAIT_MS,
      });
    }
    default:
      throw new Error(`Le connecteur de paiement « ${config.PAYMENT_PROVIDER} » n'est pas encore implémenté : voir docs/PAIEMENTS.md`);
  }
}

const CONFIG_KEYS = [
  'PAYMENT_PROVIDER', 'PAYMENT_WEBHOOK_SECRET', 'PAYMENT_CHARGE_WAIT_MS', 'PUBLIC_BASE_URL', 'MTN_BASE_URL', 'MTN_TARGET_ENVIRONMENT', 'MTN_CURRENCY',
  'MTN_COLLECTION_SUBSCRIPTION_KEY', 'MTN_COLLECTION_API_USER', 'MTN_COLLECTION_API_KEY',
  'MTN_DISBURSEMENT_SUBSCRIPTION_KEY', 'MTN_DISBURSEMENT_API_USER', 'MTN_DISBURSEMENT_API_KEY',
] as const;

export function paymentConfigFrom(config: ConfigService<Env, true>): PaymentConfig {
  return Object.fromEntries(CONFIG_KEYS.map((k) => [k, config.get(k, { infer: true })])) as PaymentConfig;
}
