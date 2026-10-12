import { Module } from '@nestjs/common';
import { MatchingService } from './matching.service';
import { AlertsService } from './alerts.service';
import { SearchController } from './search.controller';

@Module({ controllers: [SearchController], providers: [MatchingService, AlertsService], exports: [MatchingService] })
export class MatchingModule {}
