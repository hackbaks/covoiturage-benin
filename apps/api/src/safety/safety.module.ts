import { Module } from '@nestjs/common';
import { AbuseService } from '../abuse/abuse.service';
import { AdminModule } from '../admin/admin.module';
import { RolesGuard } from '../auth/roles.guard';
import { DriversModule } from '../drivers/drivers.module';
import { PaymentsModule } from '../payments/payments.module';
import { BlocksService } from './blocks.service';
import { EmergencyService } from './emergency.service';
import { IncidentAccessService } from './incident-access.service';
import { IncidentsAdminService } from './incidents-admin.service';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';
import { ReportsService } from './reports.service';
import { SafetyController, SharedTripController } from './safety.controller';
import { ShareService } from './share.service';

@Module({
  imports: [DriversModule, PaymentsModule, AdminModule], // DriversModule fournit AuditService
  controllers: [SafetyController, SharedTripController, IncidentsController],
  providers: [ReportsService, BlocksService, EmergencyService, ShareService, AbuseService, IncidentsService, IncidentsAdminService, IncidentAccessService, RolesGuard],
  exports: [AbuseService],
})
export class SafetyModule {}
