import { Module } from '@nestjs/common';
import { CountriesModule } from '../countries/countries.module';
import { MatchingModule } from '../matching/matching.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { RecurringTripsService } from './recurring-trips.service';
import { TripArchiveJob } from './trip-archive.job';
import { TripLifecycleController } from './trip-lifecycle.controller';
import { TripLifecycleService } from './trip-lifecycle.service';
import { TripSearchController } from './trip-search.controller';
import { TripsController } from './trips.controller';
import { TripsService } from './trips.service';

@Module({
  imports: [CountriesModule, MatchingModule, ReviewsModule],
  // Ordre important : les routes statiques (trips/search, trips/history…) doivent précéder « trips/:id ».
  controllers: [TripSearchController, TripLifecycleController, TripsController],
  providers: [TripsService, RecurringTripsService, TripLifecycleService, TripArchiveJob],
  exports: [TripsService, TripLifecycleService],
})
export class TripsModule {}
