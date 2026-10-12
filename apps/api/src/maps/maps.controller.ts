import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MapsService } from './maps.service';

class AutocompleteQuery {
  @IsString() @MinLength(2) @MaxLength(100) q: string;
}

class GeocodeQuery {
  @IsString() @MinLength(2) @MaxLength(200) address: string;
}

/** Proxy cartographique : la clé du fournisseur ne quitte jamais le serveur, et les appels (facturés) sont limités. */
@ApiTags('maps')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Throttle({ default: { limit: 40, ttl: 60_000 } })
@Controller('maps')
export class MapsController {
  constructor(private readonly maps: MapsService) {}

  @Get('autocomplete')
  autocomplete(@Query() { q }: AutocompleteQuery) {
    return this.maps.autocomplete(q);
  }

  @Get('geocode')
  geocode(@Query() { address }: GeocodeQuery) {
    return this.maps.geocode(address);
  }
}
