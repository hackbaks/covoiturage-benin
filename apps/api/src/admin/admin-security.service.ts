import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RECURRING_FAILURES_THRESHOLD, SecurityMetrics, buildAnomalies } from './security-summary';

const HOUR_MS = 3_600_000;
const STALE_PENDING_MS = 10 * 60_000;
const STUCK_REPLACEMENT_MS = 15 * 60_000;

/** Tableau de bord de sécurité et de fiabilité : anomalies de paiement, litiges, reversements bloqués (super-administrateur). */
@Injectable()
export class AdminSecurityService {
  constructor(private readonly prisma: PrismaService) {}

  async summary(now = new Date()) {
    const since24h = new Date(now.getTime() - 24 * HOUR_MS);
    const p = this.prisma;
    const [
      failedPayments24h, failedByPayer, stalePending, frozenPayouts, failedPayouts, overduePayouts, failedRefunds, overdueRefunds,
      disputed, frozenIncidents, stuckReplacements, failedNotifications, abuseFlags, emergencies,
    ] = await Promise.all([
      p.payment.count({ where: { status: 'FAILED', createdAt: { gte: since24h } } }),
      p.payment.groupBy({ by: ['payerId'], where: { status: 'FAILED', createdAt: { gte: since24h } }, _count: true }),
      p.payment.count({ where: { status: 'PENDING', createdAt: { lt: new Date(now.getTime() - STALE_PENDING_MS) } } }),
      p.payout.count({ where: { status: 'FROZEN' } }),
      p.payout.count({ where: { status: 'FAILED' } }),
      p.payout.count({ where: { status: 'PENDING', scheduledFor: { lt: new Date(now.getTime() - HOUR_MS) } } }),
      p.refund.count({ where: { status: 'FAILED' } }),
      p.refund.count({ where: { status: 'PENDING', createdAt: { lt: new Date(now.getTime() - HOUR_MS) } } }),
      p.payment.count({ where: { status: 'DISPUTED' } }),
      p.report.count({ where: { paymentFrozen: true, status: { in: ['OPEN', 'WAITING_DETAILS', 'IN_REVIEW'] } } }),
      p.replacementCase.count({ where: { status: 'SEARCHING', createdAt: { lt: new Date(now.getTime() - STUCK_REPLACEMENT_MS) } } }),
      p.notification.count({ where: { status: 'FAILED', createdAt: { gte: since24h } } }),
      p.abuseFlag.count({ where: { status: 'OPEN' } }),
      p.emergencyEvent.count({ where: { handled: false } }),
    ]);

    // Identifiants seulement (aucun téléphone) : l'équipe ouvre la fiche utilisateur, ce qui est audité.
    const recurringFailures = failedByPayer
      .filter((g) => g._count >= RECURRING_FAILURES_THRESHOLD)
      .map((g) => ({ payerId: g.payerId, failures: g._count }))
      .sort((a, b) => b.failures - a.failures)
      .slice(0, 20);

    const metrics: SecurityMetrics = {
      failedPayments24h, recurringFailures, stalePendingPayments: stalePending, frozenPayouts, failedPayouts, overduePayouts,
      failedRefunds, overdueRefunds, disputedPayments: disputed, openFrozenIncidents: frozenIncidents, stuckReplacements,
      failedNotifications24h: failedNotifications, openAbuseFlags: abuseFlags, unhandledEmergencies: emergencies,
    };
    // Indicateurs à plat (noms attendus par le back-office), en plus du détail et de la liste d'anomalies.
    return {
      generatedAt: now,
      failedPayments: failedPayments24h,
      stalePendingPayments: stalePending,
      blockedPayouts: frozenPayouts + failedPayouts,
      frozenPayouts,
      failedPayouts,
      openDisputes: disputed,
      failedRefunds,
      anomalies: buildAnomalies(metrics),
      metrics,
    };
  }
}
