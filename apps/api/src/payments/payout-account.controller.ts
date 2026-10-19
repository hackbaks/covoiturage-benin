import { Body, Controller, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PayoutAccountDto, VerifyPayoutAccountDto } from './payments.dto';
import { PayoutAccountService } from './payout-account.service';
import { RecentAuthGuard } from './recent-auth.guard';

/** Numéro de reversement dédié et vérifié du conducteur. */
@ApiTags('payout-account')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('payout-account')
export class PayoutAccountController {
  constructor(private readonly accounts: PayoutAccountService) {}

  @Get()
  get(@CurrentUser() u: AuthUser) {
    return this.accounts.get(u.id);
  }

  @Put()
  @UseGuards(RecentAuthGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  set(@CurrentUser() u: AuthUser, @Body() dto: PayoutAccountDto) {
    return this.accounts.set(u.id, dto);
  }

  @Post('verify')
  @UseGuards(RecentAuthGuard)
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verify(@CurrentUser() u: AuthUser, @Body() dto: VerifyPayoutAccountDto) {
    return this.accounts.verify(u.id, dto.code);
  }
}
