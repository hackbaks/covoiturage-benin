import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { LegalDocument } from '@prisma/client';
import { IsIn, IsString, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LegalService } from './legal.service';

class AcceptDto {
  @IsIn(['TERMS', 'PRIVACY', 'DRIVER_CHARTER']) document: LegalDocument;
  @IsString() @MaxLength(40) version: string;
}

@ApiTags('legal')
@Controller()
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  /** Public : les textes doivent pouvoir être lus avant de créer un compte. */
  @Get('legal')
  texts() {
    return this.legal.texts();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me/legal')
  status(@CurrentUser() u: AuthUser) {
    return this.legal.status(u.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('me/legal/accept')
  @HttpCode(200)
  accept(@CurrentUser() u: AuthUser, @Body() dto: AcceptDto) {
    return this.legal.accept(u.id, dto.document, dto.version);
  }
}
