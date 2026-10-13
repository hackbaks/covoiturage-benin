import { Module } from '@nestjs/common';
import { AuditService } from '../admin/audit.service';
import { RolesGuard } from '../auth/roles.guard';
import { AdminVehiclesService } from './admin-vehicles.service';
import { AdminVehiclesController, VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
  controllers: [VehiclesController, AdminVehiclesController],
  providers: [VehiclesService, AdminVehiclesService, AuditService, RolesGuard],
  exports: [VehiclesService],
})
export class VehiclesModule {}
