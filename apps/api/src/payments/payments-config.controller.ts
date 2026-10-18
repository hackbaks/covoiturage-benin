import { BadRequestException, Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditService } from '../admin/audit.service';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { SettingsService } from '../settings/settings.service';
import { validateCancellationPolicy, validateCommissionPolicy } from './money';
import { CancellationDto, CommissionDto, PayoutScheduleDto } from './payments.dto';

/** Paramètres financiers : lecture publique (transparence), modification réservée à la finance et auditée. */
@ApiTags('payments-config')
@Controller()
export class PaymentsConfigController {
  constructor(
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  @Get('commissions/config')
  async commission() {
    return { commission: await this.settings.commission(), paymentsEnabled: await this.settings.paymentsEnabled() };
  }

  @Get('cancellation-policy')
  async cancellation() {
    return this.settings.cancellationPolicy();
  }

  @Put('admin/settings/commission')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  async setCommission(@CurrentUser() a: AuthUser, @Body() dto: CommissionDto) {
    const policy = { mode: dto.mode, value: dto.value, chargedTo: dto.chargedTo };
    const error = validateCommissionPolicy(policy);
    if (error) throw new BadRequestException(error);
    const before = await this.settings.commission();
    await this.settings.set('commission', policy);
    await this.audit.record(a.id, 'FINANCE_SETTING_CHANGED', { type: 'Setting', id: 'commission' }, { before: { ...before }, after: { ...policy } });
    return { key: 'commission', value: policy };
  }

  /** Même effet que PUT admin/settings/commission : route de la spécification 1 (nouveaux paiements seulement). */
  @Post('commissions/config')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  configureCommission(@CurrentUser() a: AuthUser, @Body() dto: CommissionDto) {
    return this.setCommission(a, dto);
  }

  @Put('admin/settings/cancellation')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  async setCancellation(@CurrentUser() a: AuthUser, @Body() dto: CancellationDto) {
    const policy = { tiers: dto.tiers.map((t) => ({ minHours: t.minHours, penaltyPct: t.penaltyPct })) };
    const error = validateCancellationPolicy(policy);
    if (error) throw new BadRequestException(error);
    const before = await this.settings.cancellationPolicy();
    await this.settings.set('cancellation', policy);
    await this.audit.record(a.id, 'FINANCE_SETTING_CHANGED', { type: 'Setting', id: 'cancellation' }, { before: JSON.parse(JSON.stringify(before)), after: JSON.parse(JSON.stringify(policy)) });
    return { key: 'cancellation', value: policy };
  }

  /** Calendrier de reversement : délai entre la fin du trajet et le versement au conducteur. */
  @Post('payouts/schedule')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  async schedule(@CurrentUser() a: AuthUser, @Body() dto: PayoutScheduleDto) {
    const before = await this.settings.payoutDelayHours();
    await this.settings.set('payouts.delayHours', dto.delayHours);
    await this.audit.record(a.id, 'FINANCE_SETTING_CHANGED', { type: 'Setting', id: 'payouts.delayHours' }, { before, after: dto.delayHours });
    return { delayHours: dto.delayHours };
  }
}
