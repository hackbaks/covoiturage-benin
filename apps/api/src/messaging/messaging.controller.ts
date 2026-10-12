import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MAX_BODY_LENGTH, PREDEFINED_KEYS, PREDEFINED_MESSAGES } from './messages';
import { MessagingService } from './messaging.service';

export class SendMessageDto {
  @IsOptional() @IsString() @MaxLength(MAX_BODY_LENGTH * 2) body?: string;
  @IsOptional() @IsIn(PREDEFINED_KEYS) predefinedKey?: string;
}

class ReportMessageDto {
  @IsString() @MaxLength(200) reason: string;
}

class ListQuery {
  @IsOptional() @Type(() => Date) @IsDate() before?: Date;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

@ApiTags('messages')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}

  @Get('messages/predefined')
  predefined() {
    return Object.entries(PREDEFINED_MESSAGES).map(([key, text]) => ({ key, text }));
  }

  @Get('bookings/:id/messages')
  list(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: ListQuery) {
    return this.messaging.list(u.id, id, q.before, q.limit ?? 50);
  }

  @Post('bookings/:id/messages')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async send(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SendMessageDto) {
    return (await this.messaging.send(u.id, id, dto)).message;
  }

  @Post('messages/:id/report')
  @HttpCode(200)
  report(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReportMessageDto) {
    return this.messaging.report(u.id, id, dto.reason);
  }
}
