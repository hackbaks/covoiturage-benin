import { describe, expect, it } from 'vitest';
import { ACTION_CHIPS, auditCsv, filterByTarget } from '../audit';
import { QUEUE_CAP, buildExtraTiles } from '../dashboard';
import {
  availableActions, dayParam, disputesFromAudit, flowBars, ledgerCsv, payoutCount, payoutTotal, periodQuery, statusBars, summaryCount,
  type AuditEntry, type FinanceSummary,
} from '../finance';
import { asItems, countByStatus, isIncidentAction, isOpenIncident, sortIncidents, type Incident } from '../incidents';
import { failureRate, normalizeStats, securityCards, securityFromFinance, summarizeReplacements, validateSend, replacementItems } from '../ops';
import { findSimpleSetting, SIMPLE_SETTINGS } from '../settings-catalog';
import { settingValue } from '../settings-form';

const summary: FinanceSummary = {
  period: { from: '2026-09-01T00:00:00Z', to: '2026-10-01T00:00:00Z' },
  collectedXof: 100000, commissionsXof: 10000, penaltiesXof: 500, refundedXof: 4000, paidOutXof: 80000,
  payments: [{ status: 'HELD', count: 5, passengerPaysXof: 50000, commissionXof: 5000 }, { status: 'FAILED', count: 2, passengerPaysXof: 0, commissionXof: 0 }, { status: 'DISPUTED', count: 1, passengerPaysXof: 3000, commissionXof: 300 }],
  payouts: [{ status: 'PENDING', count: 3, amountXof: 20000 }, { status: 'FROZEN', count: 1, amountXof: 2700 }],
  prices: { tripsPublished: 40, averageTripPriceXof: 2500, averagePaidSubtotalXof: 2300 },
};
const log = (over: Partial<AuditEntry>): AuditEntry => ({ id: 'x', actorId: 'a', action: 'FINANCE_PAYOUT_FROZEN', targetType: 'Payment', targetId: 'p1', metadata: null, createdAt: '2026-10-01T10:00:00Z', ...over });

describe('finance', () => {
  it('lit les compteurs et montants par statut', () => {
    expect(summaryCount(summary, 'FAILED')).toBe(2);
    expect(summaryCount(summary, 'RELEASED')).toBe(0);
    expect(payoutCount(summary, 'FROZEN')).toBe(1);
    expect(payoutTotal(summary, 'PENDING')).toBe(20000);
    expect(payoutTotal(summary, 'PAID')).toBe(0);
  });
  it('prépare les barres du graphique', () => {
    expect(flowBars(summary).map((b) => b.label)).toEqual(['Encaissé', 'Commissions', 'Remboursé', 'Reversé']);
    expect(statusBars(summary)).toEqual([{ label: 'En séquestre', value: 5 }, { label: 'Échoué', value: 2 }, { label: 'En litige', value: 1 }]);
  });
  it('ignore un jour mal formé et couvre le dernier jour en entier', () => {
    expect(dayParam('2026-10-12')).toBe('2026-10-12');
    expect(dayParam('12/10/2026')).toBeUndefined();
    expect(dayParam('2026-13-45')).toBeUndefined();
    expect(periodQuery('2026-10-01', '2026-10-02')).toEqual({ from: '2026-10-01T00:00:00+01:00', to: '2026-10-02T23:59:59+01:00' });
    expect(periodQuery()).toEqual({ from: undefined, to: undefined });
  });
  it('reconstitue les litiges : un gel ouvre, une levée ferme', () => {
    const logs = [
      log({ id: '3', action: 'FINANCE_DISPUTE_RELEASED', targetId: 'p1', createdAt: '2026-10-03T10:00:00Z' }),
      log({ id: '2', targetId: 'p2', metadata: { reason: 'Double débit' }, createdAt: '2026-10-02T10:00:00Z' }),
      log({ id: '1', targetId: 'p1', metadata: { reason: 'Fraude' }, createdAt: '2026-10-01T10:00:00Z' }),
      log({ id: '0', targetId: null }),
    ];
    const { open, closed } = disputesFromAudit(logs);
    expect(open.map((d) => d.paymentId)).toEqual(['p2']);
    expect(open[0].reason).toBe('Double débit');
    expect(closed.map((d) => d.paymentId)).toEqual(['p1']);
    expect(closed[0].closedAt).toBe('2026-10-03T10:00:00Z');
  });
  it('une levée sans gel connu est ignorée', () => {
    expect(disputesFromAudit([log({ action: 'FINANCE_DISPUTE_RELEASED' })])).toEqual({ open: [], closed: [] });
  });
  it('exporte le journal en CSV sans formule active', () => {
    const csv = ledgerCsv([{ id: '=cmd', paymentId: 'p', userId: null, type: 'COMMISSION', amountXof: 300, metadata: null, createdAt: '2026-10-01T10:00:00Z' }]);
    expect(csv).toContain('Commission');
    expect(csv).toContain("'=cmd");
    expect(csv.split('\r\n')[0]).toContain('montant_fcfa');
  });
  it('n’autorise que les actions compatibles avec l’état du paiement', () => {
    expect(availableActions({ status: 'HELD', payout: null })).toEqual({ refund: true, freeze: true, release: false });
    expect(availableActions({ status: 'DISPUTED', payout: null })).toEqual({ refund: true, freeze: false, release: true });
    expect(availableActions({ status: 'RELEASED', payout: { status: 'PENDING' } })).toEqual({ refund: false, freeze: true, release: false });
    expect(availableActions({ status: 'RELEASED', payout: { status: 'FROZEN' } })).toEqual({ refund: false, freeze: false, release: true });
    expect(availableActions({ status: 'REFUNDED', payout: null })).toEqual({ refund: false, freeze: false, release: false });
  });
});

describe('audit', () => {
  const entries = [log({ targetType: 'Payment' }), log({ id: 'y', targetType: 'User' })];
  it('filtre par type de cible, une valeur inconnue ne filtre pas', () => {
    expect(filterByTarget(entries, 'User')).toHaveLength(1);
    expect(filterByTarget(entries, 'Inconnu')).toHaveLength(2);
    expect(filterByTarget(entries, undefined)).toHaveLength(2);
  });
  it('exporte en CSV et propose des raccourcis', () => {
    expect(auditCsv(entries)).toContain('FINANCE_PAYOUT_FROZEN');
    expect(ACTION_CHIPS.some(([p]) => p === 'FINANCE_')).toBe(true);
  });
});

describe('incidents', () => {
  const inc = (id: string, severity: string, createdAt: string, status = 'RECEIVED'): Incident => ({ id, category: 'SAFETY', severity, status, createdAt });
  it('trie les critiques d’abord puis les plus anciens', () => {
    const sorted = sortIncidents([inc('b', 'LOW', '2026-01-01'), inc('c', 'CRITICAL', '2026-03-01'), inc('d', 'CRITICAL', '2026-02-01'), inc('e', 'MEDIUM', '2026-01-01')]);
    expect(sorted.map((i) => i.id)).toEqual(['d', 'c', 'e', 'b']);
  });
  it('accepte une liste nue ou une page, jamais d’exception', () => {
    expect(asItems([1, 2])).toEqual([1, 2]);
    expect(asItems({ items: [3] })).toEqual([3]);
    expect(asItems(null)).toEqual([]);
    expect(asItems({ items: 'x' })).toEqual([]);
  });
  it('compte les statuts et reconnaît les incidents ouverts et les mesures valides', () => {
    expect(countByStatus([inc('a', 'LOW', 'x'), inc('b', 'LOW', 'x', 'RESOLVED')])).toEqual({ RECEIVED: 1, RESOLVED: 1 });
    expect(isOpenIncident({ status: 'RESOLVED' })).toBe(false);
    expect(isOpenIncident({ status: 'INVESTIGATING' })).toBe(true);
    expect(isIncidentAction('REFUND')).toBe(true);
    expect(isIncidentAction('DELETE_ALL')).toBe(false);
  });
});

describe('remplacements, notifications, sécurité', () => {
  it('résume les remplacements', () => {
    const s = summarizeReplacements(replacementItems({ items: [
      { id: '1', status: 'REFUNDED', createdAt: 'x', refundXof: 2000 },
      { id: '2', status: 'REFUNDED', createdAt: 'x', refundXof: null },
      { id: '3', status: 'TRANSFERRED', createdAt: 'x' },
      { id: '4', status: 'SEARCHING', createdAt: 'x' },
      { id: '5', status: 'OFFERED', createdAt: 'x' },
    ] }));
    expect(s).toEqual({ total: 5, searching: 1, offered: 1, transferred: 1, refunded: 2, refundedXof: 2000 });
  });
  it('normalise les statistiques sous plusieurs formes', () => {
    expect(normalizeStats({ SMS: 10, EMAIL: { sent: 5, failed: 1, queued: 2 } })).toEqual([
      { key: 'SMS', sent: 10, failed: 0, queued: 0 }, { key: 'EMAIL', sent: 5, failed: 1, queued: 2 },
    ]);
    expect(normalizeStats([{ channel: 'PUSH', sent: 3, failed: 3 }])).toEqual([{ key: 'PUSH', sent: 3, failed: 3, queued: 0 }]);
    expect(normalizeStats(undefined)).toEqual([]);
  });
  it('taux d’échec : null sans envoi', () => {
    expect(failureRate({ key: 'a', sent: 0, failed: 0, queued: 4 })).toBeNull();
    expect(failureRate({ key: 'a', sent: 3, failed: 1, queued: 0 })).toBe(0.25);
  });
  it('contrôle un envoi ciblé', () => {
    const ok = { userId: '3f2b8c1e-0a4d-4f5e-9b6a-1c2d3e4f5a6b', channel: 'SMS', title: 'Dossier', body: 'Bonjour' };
    expect(validateSend(ok)).toEqual([]);
    expect(validateSend({ ...ok, userId: 'x' })).toHaveLength(1);
    expect(validateSend({ ...ok, channel: 'FAX' })).toHaveLength(1);
    expect(validateSend({ ...ok, title: ' ', body: '' })).toHaveLength(2);
    expect(validateSend({ ...ok, body: 'x'.repeat(501) })).toHaveLength(1);
  });
  it('retient seulement les valeurs numériques du résumé de sécurité', () => {
    const cards = securityCards({ failedPayments: 3, openDisputes: 0, blockedPayouts: 2, note: 'x', duplicatePaymentAttempts: 4, nouveau: 1 });
    expect(cards.map((c) => c.key)).toEqual(['failedPayments', 'openDisputes', 'blockedPayouts', 'duplicatePaymentAttempts', 'nouveau']);
    expect(cards.find((c) => c.key === 'failedPayments')).toMatchObject({ title: 'Paiements en échec', alert: true });
    expect(cards.find((c) => c.key === 'openDisputes')?.alert).toBe(false);
    expect(cards.find((c) => c.key === 'duplicatePaymentAttempts')?.alert).toBe(false);
    expect(securityCards(null)).toEqual([]);
  });
  it('déduit des indicateurs du résumé financier en repli', () => {
    const cards = securityFromFinance(summary);
    expect(cards.find((c) => c.key === 'failedPayments')?.value).toBe(2);
    expect(cards.find((c) => c.key === 'frozenPayouts')).toMatchObject({ value: 1, alert: true });
  });
});

describe('tableau de bord', () => {
  it('n’affiche que les sources disponibles', () => {
    expect(buildExtraTiles({})).toEqual([]);
    const tiles = buildExtraTiles({ identityPending: 4, vehiclesPending: QUEUE_CAP, finance: summary, incidents: [{ id: 'a', status: 'RECEIVED', severity: 'CRITICAL' }, { id: 'b', status: 'RESOLVED', severity: 'LOW' }] });
    expect(tiles.map((t) => t.key)).toEqual(['identity', 'vehicles', 'incidents', 'failed', 'disputes']);
    expect(tiles.find((t) => t.key === 'vehicles')?.value).toBe('100+');
    expect(tiles.find((t) => t.key === 'incidents')).toMatchObject({ value: '1', alert: true });
    expect(tiles.find((t) => t.key === 'incidents')?.title).toMatch(/1 critique/);
  });
  it('une file vide n’alerte pas', () => {
    expect(buildExtraTiles({ identityPending: 0 })[0]).toMatchObject({ value: '0', alert: false });
  });
});

describe('réglages simples', () => {
  it('chaque réglage a une description et des bornes cohérentes', () => {
    for (const s of SIMPLE_SETTINGS) {
      expect(s.description.length).toBeGreaterThan(20);
      if (s.kind === 'number') expect(s.min).toBeLessThan(s.max!);
    }
    expect(findSimpleSetting('identity.rejectedPurgeDays')).toBeDefined();
    expect(findSimpleSetting('inconnu')).toBeUndefined();
  });
  it('convertit un nombre et un interrupteur', () => {
    const f = (k: string, v: string) => { const d = new FormData(); d.set(k, v); return d; };
    expect(settingValue('reviews.windowDays', f('value', '14'))).toBe(14);
    expect(settingValue('reviews.lowRatingThreshold', f('value', '3,5'))).toBe(3.5);
    expect(settingValue('vehicles.requireVerified', f('value', 'true'))).toBe(true);
    expect(settingValue('vehicles.requireVerified', f('value', 'false'))).toBe(false);
  });
});
