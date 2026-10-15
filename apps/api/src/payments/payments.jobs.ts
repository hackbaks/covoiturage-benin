import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, Interval } from '@nestjs/schedule';
import type { Env } from '../config/env';
import { ReconciliationService } from './reconciliation.service';
import { SettlementService } from './settlement.service';

/** Tâches périodiques d'argent : remboursements, reversements échus, paiements restés en suspens. Sûres à plusieurs instances. */
@Injectable()
export class PaymentsJobs {
  private readonly logger = new Logger(PaymentsJobs.name);

  constructor(
    private readonly settlement: SettlementService,
    private readonly reconciliation: ReconciliationService,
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

  /** Interroge l'opérateur sur les paiements en cours, puis échoue seulement ceux qu'il ne connaît pas ou ne peut plus finir. */
  @Interval(60_000)
  async stalePaymentsTick() {
    if (!this.enabled) return;
    try {
      const keep = await this.reconciliation.reconcilePending();
      await this.settlement.failStalePayments(new Date(), keep);
    } catch (e) {
      this.logger.error(`Paiements en suspens : ${(e as Error).message}`);
    }
  }

  /** Rapprochement quotidien de la veille, à 3 h (heure du Bénin, soit 2 h UTC). Les écarts vont dans le back-office. */
  @Cron('0 2 * * *')
  async dailyReconciliationTick() {
    if (!this.enabled) return;
    const yesterday = new Date(Date.now() - 86_400_000);
    await this.reconciliation.runDaily(yesterday).catch((e) => this.logger.error(`Rapprochement quotidien : ${(e as Error).message}`));
  }
}
