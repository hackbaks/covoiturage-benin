import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { RolesGuard } from '../auth/roles.guard';
import { DriversModule } from '../drivers/drivers.module';
import { TripsModule } from '../trips/trips.module';
import { AdminController } from './admin.controller';
import { AdminSecurityController } from './admin-security.controller';
import { AdminSecurityService } from './admin-security.service';
import { AdminInsightsService } from './admin-insights.service';
import { AdminModerationService } from './admin-moderation.service';
import { AdminSettingsService } from './admin-settings.service';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [DriversModule, TripsModule, BookingsModule],
  controllers: [AdminController, AdminSecurityController],
  providers: [AdminSecurityService, AdminUsersService, AdminModerationService, AdminInsightsService, AdminSettingsService, RolesGuard],
  exports: [AdminUsersService],
})
export class AdminModule {}
