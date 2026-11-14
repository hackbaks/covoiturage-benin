import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { BookingsModule } from '../bookings/bookings.module';
import type { Env } from '../config/env';
import { PaymentsAdminController } from './payments-admin.controller';
import { PaymentsConfigController } from './payments-config.controller';
import { PaymentAdjustmentsService } from './payment-adjustments.service';
import { PaymentsController } from './payments.controller';
import { PaymentsJobs } from './payments.jobs';
import { PaymentsService } from './payments.service';
import { PaymentProvider } from './provider';
import { createPaymentProvider } from './provider.factory';
import { SettlementService } from './settlement.service';
import { TransactionsService } from './transactions.service';

@Module({
  imports: [BookingsModule],
  controllers: [PaymentsController, PaymentsAdminController, PaymentsConfigController],
  providers: [
    {
      provide: PaymentProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const kind = config.get('PAYMENT_PROVIDER', { infer: true });
        if (kind === 'stub' && config.get('NODE_ENV', { infer: true }) === 'production') {
          new Logger('Payments').warn('PAIEMENTS SIMULÉS (ALLOW_SIMULATED_PAYMENTS) : aucun argent réel ne circule. Préproduction uniquement, ne pas ouvrir au public.');
        }
        return createPaymentProvider(kind);
      },
    },
    PaymentsService,
    PaymentAdjustmentsService,
    SettlementService,
    TransactionsService,
    PaymentsJobs,
    AuditService,
    RolesGuard,
  ],
  exports: [PaymentProvider, PaymentsService, PaymentAdjustmentsService, SettlementService],
})
export class PaymentsModule {}
