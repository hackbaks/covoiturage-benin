import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { RolesGuard } from '../auth/roles.guard';
import { PaymentsModule } from '../payments/payments.module';
import { DriversModule } from '../drivers/drivers.module';
import { TripsModule } from '../trips/trips.module';
import { AdminController } from './admin.controller';
import { AdminQueuesController } from './admin-queues.controller';
import { AdminRefundRetryService } from './admin-refund-retry.service';
import { AdminQueuesService } from './admin-queues.service';
import { AdminSecurityController } from './admin-security.controller';
import { AdminSecurityService } from './admin-security.service';
import { AdminInsightsService } from './admin-insights.service';
import { AdminModerationService } from './admin-moderation.service';
import { AdminSettingsService } from './admin-settings.service';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [DriversModule, TripsModule, BookingsModule, PaymentsModule],
  // AdminQueuesController d'abord : ses routes statiques précèdent `admin/trips/:id`.
  controllers: [AdminQueuesController, AdminController, AdminSecurityController],
  providers: [AdminQueuesService, AdminRefundRetryService, AdminSecurityService, AdminUsersService, AdminModerationService, AdminInsightsService, AdminSettingsService, RolesGuard],
  exports: [AdminUsersService],
})
export class AdminModule {}
