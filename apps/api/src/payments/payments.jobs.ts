import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import type { Env } from '../config/env';
import { SettlementService } from './settlement.service';

/** Tâches périodiques d'argent : remboursements, reversements échus, paiements restés en suspens. Sûres à plusieurs instances. */
@Injectable()
export class PaymentsJobs {
  private readonly logger = new Logger(PaymentsJobs.name);

  constructor(
    private readonly settlement: SettlementService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get enabled() {
    return this.config.get('JOBS_ENABLED', { infer: true });
  }

  @Interval(30_000)
  async refundsTick() {
    if (this.enabled) await this.settlement.processRefunds().catch((e) => this.logger.error(`Remboursements : ${e.message}`));
  }

  @Interval(60_000)
  async payoutsTick() {
    if (this.enabled) await this.settlement.processPayouts().catch((e) => this.logger.error(`Reversements : ${e.message}`));
  }

  // Chaque minute : un paiement Mobile Money confirmé après coup doit apparaître vite (le webhook est le chemin rapide, ceci le filet).
  @Interval(60_000)
  async stalePaymentsTick() {
    if (this.enabled) await this.settlement.failStalePayments().catch((e) => this.logger.error(`Paiements en suspens : ${e.message}`));
  }
}
