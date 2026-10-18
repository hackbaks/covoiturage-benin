import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { PageQuery } from '../common/query.dto';
import { IdentityUploadUrlDto, RejectIdentityDto, SubmitIdentityDto } from './identity.dto';
import { IdentityService } from './identity.service';

@ApiTags('identity')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class IdentityController {
  constructor(private readonly identity: IdentityService) {}

  @Post('identity/upload-url')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  uploadUrl(@CurrentUser() u: AuthUser, @Body() dto: IdentityUploadUrlDto) {
    return this.identity.createUploadUrl(u.id, dto.contentType);
  }

  @Post('identity/verify')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verify(@CurrentUser() u: AuthUser, @Body() dto: SubmitIdentityDto) {
    return this.identity.submit(u.id, dto);
  }

  @Get('identity/me/document')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  myDocument(@CurrentUser() u: AuthUser) {
    return this.identity.myDocumentUrl(u.id);
  }

  @Get('users/:id/identity-status')
  status(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.identity.statusFor(u.id, id);
  }
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@AdminRoles('VERIFICATION')
@Controller('identity')
export class IdentityAdminController {
  constructor(private readonly identity: IdentityService) {}

  @Get('pending')
  pending(@Query() q: PageQuery) {
    return this.identity.pending(q.take ?? 50, q.skip ?? 0);
  }

  @Get(':id/document-url')
  documentUrl(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.identity.documentUrl(admin.id, id);
  }

  @Post('approve/:id')
  @HttpCode(200)
  approve(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.identity.approve(admin.id, id);
  }

  @Post('reject/:id')
  @HttpCode(200)
  reject(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectIdentityDto) {
    return this.identity.reject(admin.id, id, dto);
  }
}
