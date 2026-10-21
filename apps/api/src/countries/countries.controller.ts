import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ActivationStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsLatitude, IsLongitude, IsNotEmpty, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { CountriesService, parseHypotheticalRequirements } from './countries.service';

class CreateCountryDto {
  @Matches(/^[A-Z]{2}$/) isoCode: string;
  @IsString() @IsNotEmpty() @MaxLength(80) name: string;
  @Matches(/^[A-Z]{3}$/) currencyCode: string;
  @IsString() @MaxLength(64) timezone: string;
}
class UpdateCountryDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80) name?: string;
  @IsOptional() @Matches(/^[A-Z]{3}$/) currencyCode?: string;
  @IsOptional() @IsString() @MaxLength(64) timezone?: string;
}
class StatusDto {
  @IsEnum(ActivationStatus) status: ActivationStatus;
  @IsString() @Length(5, 300) reason: string;
}
class FareCapDto {
  /** Prix maximal par place en FCFA ; `null` retire le plafond du corridor. */
  @ValidateIf((_, v) => v !== null) @Type(() => Number) @IsInt() @Min(0) @Max(1_000_000) maxFareXof: number | null;
  @IsString() @Length(5, 300) reason: string;
}
class CityDto {
  @IsString() @IsNotEmpty() @MaxLength(80) name: string;
  @Type(() => Number) @IsLatitude() latitude: number;
  @Type(() => Number) @IsLongitude() longitude: number;
}
class CorridorDto {
  @IsUUID() originCityId: string;
  @IsUUID() destinationCityId: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000) displayOrder?: number;
}
class ReasonQuery {
  @IsString() @Length(5, 300) reason: string;
}

/** Lecture publique : l'application propose les pays et les corridors ouverts. */
@ApiTags('countries')
@Controller()
export class CountriesController {
  constructor(private readonly countries: CountriesService) {}

  @Get('countries')
  list() {
    return this.countries.listActive();
  }

  /** Règle de plafond de prix du pays (transparence : le conducteur sait ce qu'il peut demander). */
  @Get('countries/:id/fare-policy')
  async farePolicy(@Param('id', ParseUUIDPipe) id: string) {
    return this.countries.farePolicyView(id);
  }

  /** Pièces exigées pour devenir conducteur et publier dans ce pays (lecture publique, avant toute candidature). */
  @Get('countries/:id/document-requirements')
  documentRequirements(@Param('id', ParseUUIDPipe) id: string) {
    return this.countries.documentRequirements(id);
  }

  @Get('countries/:id/corridors')
  async corridors(@Param('id', ParseUUIDPipe) id: string) {
    await this.countries.getActive(id);
    return this.countries.openCorridors(id);
  }
}

/** Écriture : super-administrateur seulement. Lecture : tout administrateur. */
@ApiTags('admin-countries')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminCountriesController {
  constructor(private readonly countries: CountriesService) {}

  @Get('countries')
  all() {
    return this.countries.listAll();
  }

  @Post('countries')
  @AdminRoles()
  create(@CurrentUser() a: AuthUser, @Body() dto: CreateCountryDto) {
    return this.countries.createCountry(a.id, dto);
  }

  @Put('countries/:id')
  @AdminRoles()
  update(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCountryDto) {
    return this.countries.updateCountry(a.id, id, dto);
  }

  @Post('countries/:id/status')
  @HttpCode(200)
  @AdminRoles()
  status(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    return this.countries.setCountryStatus(a.id, id, dto.status, dto.reason);
  }

  @Get('countries/:id/cities')
  cities(@Param('id', ParseUUIDPipe) id: string) {
    return this.countries.listCities(id);
  }

  @Post('countries/:id/cities')
  @AdminRoles()
  createCity(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CityDto) {
    return this.countries.createCity(a.id, id, dto);
  }

  @Post('cities/:id/status')
  @HttpCode(200)
  @AdminRoles()
  cityStatus(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    return this.countries.setCityStatus(a.id, id, dto.status, dto.reason);
  }

  @Get('countries/:id/corridors')
  corridors(@Param('id', ParseUUIDPipe) id: string) {
    return this.countries.listCorridors(id);
  }

  @Post('countries/:id/corridors')
  @AdminRoles()
  createCorridor(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CorridorDto) {
    return this.countries.createCorridor(a.id, id, dto);
  }

  @Post('corridors/:id/status')
  @HttpCode(200)
  @AdminRoles()
  corridorStatus(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) {
    return this.countries.setCorridorStatus(a.id, id, dto.status, dto.reason);
  }

  @Post('corridors/:id/fare-cap')
  @HttpCode(200)
  @AdminRoles()
  corridorFareCap(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FareCapDto) {
    return this.countries.setCorridorFareCap(a.id, id, dto.maxFareXof, dto.reason);
  }

  @Get('countries/:id/settings')
  settings(@Param('id', ParseUUIDPipe) id: string) {
    return this.countries.countrySettings(id);
  }

  /** Pour chaque clé connue : valeur effective, valeur par défaut du serveur et origine (`country` | `global` | `default`). */
  @Get('countries/:id/settings/effective')
  effectiveSettings(@Param('id', ParseUUIDPipe) id: string) {
    return this.countries.effectiveSettings(id);
  }

  /** Aperçu de blocage d'une politique de pièces hypothétique : lecture seule, aucune écriture. */
  @Post('countries/:id/document-requirements/preview')
  @HttpCode(200)
  @AdminRoles()
  previewDocumentRequirements(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.countries.previewDocumentRequirements(id, parseHypotheticalRequirements(body));
  }

  @Put('countries/:id/settings/:key')
  @AdminRoles()
  setSetting(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('key') key: string, @Body() body: { value: unknown; reason?: string }) {
    return this.countries.setCountrySetting(a.id, id, key, body?.value, body?.reason);
  }

  @Delete('countries/:id/settings/:key')
  @AdminRoles()
  clearSetting(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('key') key: string, @Query() q: ReasonQuery) {
    return this.countries.clearCountrySetting(a.id, id, key, q.reason);
  }
}
