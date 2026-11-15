import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import type { PrismaService } from '../prisma/prisma.service';
import { FedaPayClient } from './fedapay/fedapay.client';
import { FedaPayPaymentProvider } from './fedapay/fedapay.provider';
import { PrismaOperationStore } from './fedapay/prisma-operation-store';
import { PaymentProvider } from './provider';
import { createPaymentProvider } from './provider.factory';

/** Construit le connecteur de paiement choisi par la configuration (voir config/env.ts pour les combinaisons interdites en production). */
export function buildPaymentProvider(config: Pick<ConfigService<Env, true>, 'get'>, prisma: PrismaService): PaymentProvider {
  const kind = config.get('PAYMENT_PROVIDER', { infer: true });
  const logger = new Logger('Payments');
  if (kind === 'fedapay') {
    // La présence de la clé est garantie par la validation de la configuration (config/env.ts).
    const environment = config.get('FEDAPAY_ENV', { infer: true });
    if (environment === 'sandbox') logger.warn('FEDAPAY EN MODE SANDBOX : aucun argent réel ne circule.');
    return new FedaPayPaymentProvider(new FedaPayClient(config.get('FEDAPAY_SECRET_KEY', { infer: true }) as string, environment), new PrismaOperationStore(prisma));
  }
  if (kind === 'stub' && config.get('NODE_ENV', { infer: true }) === 'production') {
    logger.warn('PAIEMENTS SIMULÉS (ALLOW_SIMULATED_PAYMENTS) : aucun argent réel ne circule. Préproduction uniquement, ne pas ouvrir au public.');
  }
  return createPaymentProvider(kind);
}
