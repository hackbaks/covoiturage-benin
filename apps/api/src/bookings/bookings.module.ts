import { Module } from '@nestjs/common';
import { BookingChangesService } from './booking-changes.service';
import { BookingHistoryService } from './booking-history.service';
import { BookingJobs } from './bookings.jobs';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { ReservationsController } from './reservations.controller';

@Module({
  controllers: [BookingsController, ReservationsController],
  providers: [BookingsService, BookingJobs, BookingChangesService, BookingHistoryService],
  exports: [BookingsService, BookingChangesService],
})
export class BookingsModule {}
