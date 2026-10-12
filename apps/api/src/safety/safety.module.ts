import { Module } from '@nestjs/common';
import { AbuseService } from '../abuse/abuse.service';
import { DriversModule } from '../drivers/drivers.module';
import { BlocksService } from './blocks.service';
import { EmergencyService } from './emergency.service';
import { ReportsService } from './reports.service';
import { SafetyController, SharedTripController } from './safety.controller';
import { ShareService } from './share.service';

@Module({
  imports: [DriversModule], // fournit AuditService
  controllers: [SafetyController, SharedTripController],
  providers: [ReportsService, BlocksService, EmergencyService, ShareService, AbuseService],
  exports: [AbuseService],
})
export class SafetyModule {}
