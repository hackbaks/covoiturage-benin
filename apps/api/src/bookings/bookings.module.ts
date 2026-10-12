import { Module } from '@nestjs/common';
import { BookingJobs } from './bookings.jobs';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({ controllers: [BookingsController], providers: [BookingsService, BookingJobs], exports: [BookingsService] })
export class BookingsModule {}
