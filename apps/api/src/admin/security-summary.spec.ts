import { PROVIDER_OUTAGE_THRESHOLD, SecurityMetrics, buildAnomalies } from './security-summary';

const none: SecurityMetrics = {
  failedPayments24h: 0, recurringFailures: [], stalePendingPayments: 0, frozenPayouts: 0, failedPayouts: 0, overduePayouts: 0,
  failedRefunds: 0, overdueRefunds: 0, disputedPayments: 0, openFrozenIncidents: 0, stuckReplacements: 0, failedNotifications24h: 0,
  openAbuseFlags: 0, unhandledEmergencies: 0,
};

describe('buildAnomalies', () => {
  it('ne signale rien quand tout est calme', () => {
    expect(buildAnomalies(none)).toEqual([]);
  });
  it('classe les anomalies par gravité décroissante', () => {
    const out = buildAnomalies({ ...none, frozenPayouts: 2, failedPayouts: 1, openAbuseFlags: 3 });
    expect(out.map((a) => a.code)).toEqual(['PAYOUT_FAILED', 'ABUSE_FLAGS_OPEN', 'PAYOUT_FROZEN']);
    expect(out[0]).toMatchObject({ severity: 'CRITICAL', count: 1 });
  });
  it('signale les payeurs aux échecs récurrents sans exposer d’identité dans le message', () => {
    const out = buildAnomalies({ ...none, recurringFailures: [{ payerId: 'u1', failures: 4 }] });
    expect(out).toMatchObject([{ code: 'PAYMENT_FAILURES_RECURRING', severity: 'WARNING', count: 1 }]);
    expect(out[0].message).not.toContain('u1');
  });
  it('soupçonne une panne du prestataire au-delà du seuil seulement', () => {
    expect(buildAnomalies({ ...none, failedPayments24h: PROVIDER_OUTAGE_THRESHOLD - 1 })).toEqual([]);
    expect(buildAnomalies({ ...none, failedPayments24h: PROVIDER_OUTAGE_THRESHOLD })[0]).toMatchObject({ code: 'PAYMENT_PROVIDER_OUTAGE', severity: 'CRITICAL' });
  });
  it('une alerte d’urgence non traitée est critique', () => {
    expect(buildAnomalies({ ...none, unhandledEmergencies: 1 })[0]).toMatchObject({ code: 'EMERGENCIES_UNHANDLED', severity: 'CRITICAL' });
  });
});
