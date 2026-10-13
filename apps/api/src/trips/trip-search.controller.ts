import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MatchingService } from '../matching/matching.service';
import { CreateSavedSearchDto, SavedSearchesService } from '../matching/saved-searches.service';
import { TripSearchQueryDto, toSearchParams } from '../matching/search-query.dto';
import { SuggestionsService } from '../matching/suggestions.service';

/** Recherche étendue (spec 7). Déclaré avant `TripsController` : ces routes statiques précèdent `trips/:id`. */
@ApiTags('trips-search')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('trips/search')
export class TripSearchController {
  constructor(
    private readonly matching: MatchingService,
    private readonly saved: SavedSearchesService,
    private readonly suggestions: SuggestionsService,
  ) {}

  @Get()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  search(@CurrentUser() u: AuthUser, @Query() q: TripSearchQueryDto) {
    return this.matching.search(u.id, toSearchParams(q));
  }

  @Get('suggestions')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  suggest(@Query('q') q?: string) {
    return this.suggestions.suggest(q);
  }

  @Post('saved')
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateSavedSearchDto) {
    return this.saved.create(u.id, dto);
  }

  @Get('saved')
  list(@CurrentUser() u: AuthUser) {
    return this.saved.list(u.id);
  }

  @Delete('saved/:id')
  @HttpCode(204)
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.saved.remove(u.id, id);
  }
}
