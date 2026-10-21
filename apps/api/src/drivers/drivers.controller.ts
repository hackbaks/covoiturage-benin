import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DRIVER_DOCUMENTS } from '../legal/legal.constants';
import { LegalGuard, RequireLegal } from '../legal/legal.guard';
import { RegisterDocumentDto, UploadUrlDto } from './drivers.dto';
import { DriversService } from './drivers.service';

@ApiTags('drivers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class DriversController {
  constructor(private readonly drivers: DriversService) {}

  @Post('drivers/apply')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireLegal(...DRIVER_DOCUMENTS)
  @UseGuards(LegalGuard)
  apply(@CurrentUser() u: AuthUser) {
    return this.drivers.apply(u.id);
  }

  /** Pièces à fournir avant de candidater, d'après le pays de l'utilisateur. */
  @Get('drivers/requirements')
  requirements(@CurrentUser() u: AuthUser) {
    return this.drivers.requirements(u.id);
  }

  @Get('drivers/me')
  me(@CurrentUser() u: AuthUser) {
    return this.drivers.me(u.id);
  }

  @Post('drivers/documents/upload-url')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  uploadUrl(@CurrentUser() u: AuthUser, @Body() dto: UploadUrlDto) {
    return this.drivers.createUploadUrl(u.id, dto.contentType);
  }

  @Post('drivers/documents')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  registerDocument(@CurrentUser() u: AuthUser, @Body() dto: RegisterDocumentDto) {
    return this.drivers.registerDocument(u.id, dto);
  }
}
