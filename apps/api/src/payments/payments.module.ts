import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { BookingsModule } from '../bookings/bookings.module';
import type { Env } from '../config/env';
import { PaymentsAdminController } from './payments-admin.controller';
import { PaymentsConfigController } from './payments-config.controller';
import { PaymentAdjustmentsService } from './payment-adjustments.service';
import { PaymentsController } from './payments.controller';
import { PaymentsWebhookController } from './payments-webhook.controller';
import { PayoutAccountController } from './payout-account.controller';
import { PayoutAccountService } from './payout-account.service';
import { RecentAuthGuard } from './recent-auth.guard';
import { ReconciliationService } from './reconciliation.service';
import { PaymentsJobs } from './payments.jobs';
import { PaymentsService } from './payments.service';
import { PaymentProvider } from './provider';
import { createPaymentProvider, paymentConfigFrom } from './provider.factory';
import { SettlementService } from './settlement.service';
import { TransactionsService } from './transactions.service';

@Module({
  imports: [BookingsModule],
  controllers: [PaymentsController, PaymentsAdminController, PaymentsConfigController, PaymentsWebhookController, PayoutAccountController],
  providers: [
    {
      provide: PaymentProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => createPaymentProvider(paymentConfigFrom(config)),
    },
    PaymentsService,
    PaymentAdjustmentsService,
    SettlementService,
    ReconciliationService,
    PayoutAccountService,
    TransactionsService,
    PaymentsJobs,
    AuditService,
    RolesGuard,
    RecentAuthGuard,
  ],
  exports: [PaymentProvider, PaymentsService, PaymentAdjustmentsService, SettlementService, ReconciliationService],
})
export class PaymentsModule {}
