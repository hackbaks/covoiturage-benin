import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { DisputeDto, FinanceAuditQuery, FinanceSummaryQuery, ManualRefundDto, ReconciliationQuery, ReconciliationRunDto, ResolveDiscrepancyDto, StatementImportDto } from './payments.dto';
import { ReconciliationService } from './reconciliation.service';
import { PaymentsService } from './payments.service';
import { TransactionsService } from './transactions.service';

/** Actions financières réservées à la finance (FINANCE) et au super-administrateur. */
@ApiTags('payments-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@AdminRoles('FINANCE')
@Controller()
export class PaymentsAdminController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly transactions: TransactionsService,
    private readonly reconciliation: ReconciliationService,
  ) {}

  @Post('payments/:id/refund')
  @HttpCode(200)
  refund(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ManualRefundDto) {
    return this.payments.refundManually(a.id, id, dto);
  }

  @Post('disputes/:paymentId/freeze-payout')
  @HttpCode(200)
  freeze(@CurrentUser() a: AuthUser, @Param('paymentId', ParseUUIDPipe) paymentId: string, @Body() dto: DisputeDto) {
    return this.payments.freezePayout(a.id, paymentId, dto.reason);
  }

  @Post('disputes/:paymentId/release')
  @HttpCode(200)
  release(@CurrentUser() a: AuthUser, @Param('paymentId', ParseUUIDPipe) paymentId: string) {
    return this.payments.releaseDispute(a.id, paymentId);
  }

  @Get('transactions/audit')
  audit(@CurrentUser() a: AuthUser, @Query() q: FinanceAuditQuery) {
    return this.transactions.auditTrail(a.id, q);
  }

  @Get('admin/finance/reconciliation')
  discrepancies(@Query() q: ReconciliationQuery) {
    return this.reconciliation.list(q);
  }

  @Post('admin/finance/reconciliation/run')
  @HttpCode(200)
  run(@Body() dto: ReconciliationRunDto) {
    return this.reconciliation.runDaily(new Date(dto.day));
  }

  @Post('admin/finance/reconciliation/import')
  @HttpCode(200)
  importStatement(@CurrentUser() a: AuthUser, @Body() dto: StatementImportDto) {
    return this.reconciliation.importStatement(
      a.id,
      new Date(dto.day),
      dto.lines.map((l) => ({ ...l, reference: l.reference ?? null, feeXof: l.feeXof ?? null, at: new Date(l.at) })),
    );
  }

  @Post('admin/finance/reconciliation/:id/resolve')
  @HttpCode(200)
  resolve(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveDiscrepancyDto) {
    return this.reconciliation.resolve(a.id, id, dto.status, dto.note);
  }

  @Get('admin/finance/summary')
  summary(@Query() q: FinanceSummaryQuery) {
    return this.transactions.financeSummary(q);
  }
}
