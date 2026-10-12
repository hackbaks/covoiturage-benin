import { Module } from '@nestjs/common';
import { RecurringTripsService } from './recurring-trips.service';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';

@Module({
  controllers: [TripsController],
  providers: [TripsService, RecurringTripsService],
  exports: [TripsService],
})
export class TripsModule {}
