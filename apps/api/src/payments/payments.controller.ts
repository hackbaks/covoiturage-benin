import { Body, Controller, Get, Header, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ExportQuery, HistoryQuery, PayoutsQuery, ProcessPaymentDto, QuoteQuery } from './payments.dto';
import { PaymentsService } from './payments.service';
import { TransactionsService } from './transactions.service';

/** Routes de l'utilisateur connecté : devis, paiement, reçus, reversements et historique. */
@ApiTags('payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly transactions: TransactionsService,
  ) {}

  @Get('bookings/quote')
  quote(@Query() q: QuoteQuery) {
    return this.payments.quote(q.tripId, q.seats ?? 1);
  }

  @Post('payments/process')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  process(@CurrentUser() u: AuthUser, @Headers('idempotency-key') key: string | undefined, @Body() dto: ProcessPaymentDto) {
    return this.payments.process(u.id, key, dto);
  }

  @Get('payments/:id')
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.get(u.id, id);
  }

  @Get('payouts')
  payouts(@CurrentUser() u: AuthUser, @Query() q: PayoutsQuery) {
    return this.transactions.payouts(u.id, q);
  }

  @Get('transactions/history')
  history(@CurrentUser() u: AuthUser, @Query() q: HistoryQuery) {
    return this.transactions.history(u.id, q);
  }

  @Get('transactions/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="transactions.csv"')
  @HttpCode(200)
  exportCsv(@CurrentUser() u: AuthUser, @Query() q: ExportQuery) {
    return this.transactions.exportCsv(u.id, q);
  }

  // Alias REST « payments/:id/receipt » de la route historique « receipts/:paymentId ».
  @Get(['payments/:paymentId/receipt', 'receipts/:paymentId'])
  receipt(@CurrentUser() u: AuthUser, @Param('paymentId', ParseUUIDPipe) paymentId: string) {
    return this.transactions.receipt(u.id, paymentId);
  }
}
