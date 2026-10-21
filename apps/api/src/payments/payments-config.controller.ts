import { BadRequestException, Body, Controller, Get, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditService } from '../admin/audit.service';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { SettingsService } from '../settings/settings.service';
import { validateCancellationPolicy, validateCommissionPolicy } from './money';
import { DEFAULT_COUNTRY_ID } from '../countries/countries.constants';
import { CancellationDto, CommissionDto, CountryQuery, PayoutScheduleDto } from './payments.dto';

/** Paramètres financiers : lecture publique (transparence), modification réservée à la finance et auditée. */
@ApiTags('payments-config')
@Controller()
export class PaymentsConfigController {
  constructor(
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  @Get('commissions/config')
  async commission(@Query() q: CountryQuery) {
    const country = q.countryId ?? DEFAULT_COUNTRY_ID;
    const v = await this.settings.commissionVersion(country);
    return { commission: v.policy, version: v.version, effectiveFrom: v.effectiveFrom.toISOString(), paymentsEnabled: await this.settings.paymentsEnabled(country) };
  }

  @Get('cancellation-policy')
  async cancellation(@Query() q: CountryQuery) {
    const v = await this.settings.cancellationVersion(q.countryId ?? DEFAULT_COUNTRY_ID);
    return { ...v.policy, version: v.version, effectiveFrom: v.effectiveFrom.toISOString() };
  }

  /** Historique complet : chaque version, qui l'a publiée, quand elle prend effet, pourquoi. */
  @Get('admin/settings/commission/versions')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  commissionVersions(@Query() q: CountryQuery) {
    return this.settings.commissionVersions(q.countryId);
  }

  @Get('admin/settings/cancellation/versions')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  cancellationVersions(@Query() q: CountryQuery) {
    return this.settings.cancellationVersions(q.countryId);
  }

  /** Publie une NOUVELLE version : les réservations déjà créées gardent la leur, seules les suivantes l'appliquent. */
  @Put('admin/settings/commission')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  async setCommission(@CurrentUser() a: AuthUser, @Body() dto: CommissionDto) {
    const policy = { mode: dto.mode, value: dto.value, chargedTo: dto.chargedTo };
    const error = validateCommissionPolicy(policy);
    if (error) throw new BadRequestException(error);
    const countryId = dto.countryId ?? DEFAULT_COUNTRY_ID;
    const before = await this.settings.commissionVersion(countryId);
    const created = await this.settings.publishCommission(countryId, policy, { adminId: a.id, reason: dto.reason, effectiveFrom: dto.effectiveFrom });
    await this.audit.record(a.id, 'FINANCE_SETTING_CHANGED', { type: 'Setting', id: 'commission' }, {
      countryId, version: created.version, effectiveFrom: created.effectiveFrom.toISOString(), reason: dto.reason ?? null,
      before: { ...before.policy, version: before.version }, after: { ...policy },
    });
    return { key: 'commission', value: policy, version: created.version, effectiveFrom: created.effectiveFrom };
  }

  @Put('admin/settings/cancellation')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminRoles('FINANCE')
  async setCancellation(@CurrentUser() a: AuthUser, @Body() dto: CancellationDto) {
    const policy = { tiers: dto.tiers.map((t) => ({ minHours: t.minHours, penaltyPct: t.penaltyPct })) };
    const error = validateCancellationPolicy(policy);
    if (error) throw new BadRequestException(error);
    const countryId = dto.countryId ?? DEFAULT_COUNTRY_ID;
    const before = await this.settings.cancellationVersion(countryId);
    const created = await this.settings.publishCancellation(countryId, policy, { adminId: a.id, reason: dto.reason, effectiveFrom: dto.effectiveFrom });
    await this.audit.record(a.id, 'FINANCE_SETTING_CHANGED', { type: 'Setting', id: 'cancellation' }, {
      countryId, version: created.version, effectiveFrom: created.effectiveFrom.toISOString(), reason: dto.reason ?? null,
      before: JSON.parse(JSON.stringify({ ...before.policy, version: before.version })), after: JSON.parse(JSON.stringify(policy)),
    });
    return { key: 'cancellation', value: policy, version: created.version, effectiveFrom: created.effectiveFrom };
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
