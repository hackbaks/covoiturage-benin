import { Module } from '@nestjs/common';
import { MatchingService } from './matching.service';
import { SearchController } from './search.controller';

@Module({ controllers: [SearchController], providers: [MatchingService], exports: [MatchingService] })
export class MatchingModule {}
