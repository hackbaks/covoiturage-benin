import { Module } from '@nestjs/common';
import { AdminDriversController } from '../admin/admin-drivers.controller';
import { AdminDriversService } from '../admin/admin-drivers.service';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { TripsModule } from '../trips/trips.module';
import { DocumentExpiryService } from './document-expiry.service';
import { DriversController } from './drivers.controller';
import { DriversService } from './drivers.service';

@Module({
  imports: [TripsModule], // annulation des trajets à venir d'un conducteur suspendu
  controllers: [DriversController, AdminDriversController],
  providers: [DriversService, AdminDriversService, AuditService, DocumentExpiryService, RolesGuard],
  exports: [DriversService, AuditService],
})
export class DriversModule {}
