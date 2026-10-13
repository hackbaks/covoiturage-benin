import { Module } from '@nestjs/common';
import { MatchingService } from './matching.service';
import { AlertsService } from './alerts.service';
import { SavedSearchesService } from './saved-searches.service';
import { SearchController } from './search.controller';
import { SuggestionsService } from './suggestions.service';

@Module({
  controllers: [SearchController],
  providers: [MatchingService, AlertsService, SavedSearchesService, SuggestionsService],
  exports: [MatchingService, SavedSearchesService, SuggestionsService],
})
export class MatchingModule {}
