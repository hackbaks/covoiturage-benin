import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { RolesGuard } from '../auth/roles.guard';
import { DriversModule } from '../drivers/drivers.module';
import { TripsModule } from '../trips/trips.module';
import { AdminController } from './admin.controller';
import { AdminInsightsService } from './admin-insights.service';
import { AdminModerationService } from './admin-moderation.service';
import { AdminSettingsService } from './admin-settings.service';
import { AdminUsersService } from './admin-users.service';

@Module({
  imports: [DriversModule, TripsModule, BookingsModule],
  controllers: [AdminController],
  providers: [AdminUsersService, AdminModerationService, AdminInsightsService, AdminSettingsService, RolesGuard],
})
export class AdminModule {}
