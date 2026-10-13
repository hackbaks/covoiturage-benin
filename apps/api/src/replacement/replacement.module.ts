import { Module } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { MatchingModule } from '../matching/matching.module';
import { PaymentsModule } from '../payments/payments.module';
import { TripsModule } from '../trips/trips.module';
import { ReplacementAdminController, ReplacementController } from './replacement.controller';
import { ReplacementTransferService } from './replacement-transfer.service';
import { ReplacementService } from './replacement.service';

@Module({
  imports: [TripsModule, MatchingModule, PaymentsModule],
  controllers: [ReplacementController, ReplacementAdminController],
  providers: [ReplacementService, ReplacementTransferService, RolesGuard],
  exports: [ReplacementService],
})
export class ReplacementModule {}
