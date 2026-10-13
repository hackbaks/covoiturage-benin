/** Détection d'anomalies (spécification 14, tableau de sécurité) : règles pures sur des compteurs déjà calculés. */

export interface SecurityMetrics {
  failedPayments24h: number;
  recurringFailures: { payerId: string; failures: number }[];
  stalePendingPayments: number;
  frozenPayouts: number;
  failedPayouts: number;
  overduePayouts: number;
  failedRefunds: number;
  overdueRefunds: number;
  disputedPayments: number;
  openFrozenIncidents: number;
  stuckReplacements: number;
  failedNotifications24h: number;
  openAbuseFlags: number;
  unhandledEmergencies: number;
}

export type Severity = 'INFO' | 'WARNING' | 'CRITICAL';

export interface Anomaly {
  code: string;
  severity: Severity;
  count: number;
  message: string;
}

/** Nombre d'échecs de paiement en 24 h au-delà duquel un même payeur est signalé (fraude ou carte volée possible). */
export const RECURRING_FAILURES_THRESHOLD = 3;
/** Nombre d'échecs de paiement sur 24 h au-delà duquel le fournisseur est soupçonné d'être en panne. */
export const PROVIDER_OUTAGE_THRESHOLD = 20;

export function buildAnomalies(m: SecurityMetrics): Anomaly[] {
  const out: Anomaly[] = [];
  const add = (code: string, severity: Severity, count: number, message: string) => {
    if (count > 0) out.push({ code, severity, count, message });
  };
  add('PAYMENT_FAILURES_RECURRING', 'WARNING', m.recurringFailures.length, `Payeurs avec ${RECURRING_FAILURES_THRESHOLD} échecs ou plus en 24 h`);
  add('PAYMENT_PROVIDER_OUTAGE', 'CRITICAL', m.failedPayments24h >= PROVIDER_OUTAGE_THRESHOLD ? m.failedPayments24h : 0, 'Beaucoup d’échecs de paiement en 24 h : panne possible du prestataire');
  add('PAYMENT_STALE_PENDING', 'WARNING', m.stalePendingPayments, 'Paiements restés « en cours » : rapprochement avec le prestataire nécessaire');
  add('PAYOUT_FROZEN', 'INFO', m.frozenPayouts, 'Reversements gelés (litige en cours)');
  add('PAYOUT_FAILED', 'CRITICAL', m.failedPayouts, 'Reversements abandonnés après échecs : reprise manuelle');
  add('PAYOUT_OVERDUE', 'WARNING', m.overduePayouts, 'Reversements échus et non versés');
  add('REFUND_FAILED', 'CRITICAL', m.failedRefunds, 'Remboursements en échec : reprise manuelle');
  add('REFUND_OVERDUE', 'WARNING', m.overdueRefunds, 'Remboursements en attente depuis plus d’une heure');
  add('DISPUTES_OPEN', 'INFO', m.disputedPayments, 'Paiements en litige (fonds gelés)');
  add('INCIDENTS_WITH_FROZEN_FUNDS', 'WARNING', m.openFrozenIncidents, 'Incidents ouverts qui retiennent des fonds');
  add('REPLACEMENT_STUCK', 'WARNING', m.stuckReplacements, 'Recherches de remplacement bloquées : fonds encore en séquestre');
  add('NOTIFICATIONS_FAILED', 'INFO', m.failedNotifications24h, 'Notifications en échec définitif sur 24 h');
  add('ABUSE_FLAGS_OPEN', 'WARNING', m.openAbuseFlags, 'Comportements suspects non traités');
  add('EMERGENCIES_UNHANDLED', 'CRITICAL', m.unhandledEmergencies, 'Alertes d’urgence non traitées');
  const rank: Record<Severity, number> = { CRITICAL: 0, WARNING: 1, INFO: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
