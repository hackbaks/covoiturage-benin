import { Body, Controller, DefaultValuePipe, Get, HttpCode, Param, ParseEnumPipe, ParseIntPipe, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { VerificationStatus } from '@prisma/client';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { ReviewDriverDto } from '../drivers/drivers.dto';
import { AdminDriversService } from './admin-drivers.service';

class SuspendDto {
  @IsBoolean() suspended: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@AdminRoles('VERIFICATION', 'MODERATION')
@Controller('admin/drivers')
export class AdminDriversController {
  constructor(private readonly service: AdminDriversService) {}

  @Get()
  list(
    @Query('status', new ParseEnumPipe(VerificationStatus, { optional: true })) status?: VerificationStatus,
    @Query('take', new DefaultValuePipe(50), ParseIntPipe) take?: number,
    @Query('skip', new DefaultValuePipe(0), ParseIntPipe) skip?: number,
  ) {
    return this.service.list(status, take, skip);
  }

  @Get(':id')
  detail(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(admin.id, id);
  }

  @Post(':id/review')
  @HttpCode(200)
  @AdminRoles('VERIFICATION')
  review(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDriverDto) {
    return this.service.review(admin.id, id, dto);
  }

  @Post(':id/suspension')
  @HttpCode(200)
  suspend(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SuspendDto) {
    return this.service.setSuspended(admin.id, id, dto.suspended, dto.reason);
  }
}
