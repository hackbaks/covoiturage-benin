import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LegalService } from '../legal/legal.service';
import { UsersService } from './users.service';

class UpdateProfileDto {
  @IsOptional() @IsString() @MaxLength(60) firstName?: string;
  @IsOptional() @IsString() @MaxLength(60) lastName?: string;
  @IsOptional() @IsString() @MaxLength(80) district?: string;
  /** Pays de rattachement : un pays OUVERT, sinon 400. Sans effet sur les trajets et réservations existants. */
  @IsOptional() @IsUUID() countryId?: string;
  /** Mode de réservation par défaut des nouveaux trajets : vrai = chaque demande est acceptée d'office. */
  @IsOptional() @IsBoolean() autoAccept?: boolean;
}

class PhotoUploadDto {
  @IsIn(['image/jpeg', 'image/png']) contentType: string;
}

class PhotoDto {
  @IsString() @MaxLength(200) storageKey: string;
}

class DeviceTokenDto {
  @IsString() @MinLength(10) @MaxLength(4096) token: string;
  @IsIn(['android', 'ios']) platform: string;
}

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly legal: LegalService,
  ) {}

  @Get()
  async me(@CurrentUser() u: AuthUser) {
    return { ...(await this.users.me(u.id)), legal: await this.legal.status(u.id) };
  }

  @Patch()
  update(@CurrentUser() u: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.users.update(u.id, dto);
  }

  @Post('consent')
  @HttpCode(200)
  consent(@CurrentUser() u: AuthUser) {
    return this.users.recordConsent(u.id);
  }

  @Post('photo/upload-url')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  photoUpload(@CurrentUser() u: AuthUser, @Body() dto: PhotoUploadDto) {
    return this.users.createPhotoUpload(u.id, dto.contentType);
  }

  @Put('photo')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  setPhoto(@CurrentUser() u: AuthUser, @Body() dto: PhotoDto) {
    return this.users.setPhoto(u.id, dto.storageKey);
  }

  @Post('device-tokens')
  @HttpCode(204)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async deviceToken(@CurrentUser() u: AuthUser, @Body() dto: DeviceTokenDto) {
    await this.users.registerDeviceToken(u.id, dto.token, dto.platform);
  }

  @Delete()
  @HttpCode(204)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async remove(@CurrentUser() u: AuthUser) {
    await this.users.deleteAccount(u.id);
  }
}
