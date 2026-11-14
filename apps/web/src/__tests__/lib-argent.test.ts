import { describe, expect, it } from 'vitest';
import type { CancellationPolicy, CommissionPolicy, PaymentOutcome } from '@/lib/api-types';
import { bucketOf, nextPaymentDue, paidByTrip } from '@/lib/bookings';
import { formatCountdown, remainingMs } from '@/lib/countdown';
import { formatXof } from '@/lib/format';
import { computeAmounts, describeCancellationPolicy, describeCommission, hoursUntil, previewSentence, refundOnCancel } from '@/lib/money';
import { attemptAfter, IDEMPOTENCY_PATTERN, isValidPayPhone, newIdempotencyKey, startAttempt, viewOf } from '@/lib/payment';
import { readMobile, toWebImports, webBody } from './helpers/mobile-parity';

describe('copie fidèle des modules du mobile (montants, paiement, réservations)', () => {
  it.each(['money', 'payment', 'bookings'])('lib/%s.ts', (name) => {
    expect(webBody(`lib/${name}.ts`)).toBe(toWebImports(readMobile(`lib/${name}.ts`)));
  });
});

// ---- Tests du mobile repris tels quels
const NBSP = ' ';
const percent: CommissionPolicy = { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' };
const policy: CancellationPolicy = { tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] };

describe('montants et commission (miroir de l’API)', () => {
  it('commission à la charge du conducteur : le passager paie le prix, le conducteur reçoit le net', () => {
    expect(computeAmounts(1000, 1, percent)).toEqual({ subtotalXof: 1000, commissionXof: 100, passengerPaysXof: 1000, driverNetXof: 900 });
    expect(computeAmounts(1000, 3, percent).driverNetXof).toBe(2700);
  });
  it('commission à la charge du passager : elle s’ajoute au total', () => {
    expect(computeAmounts(1000, 1, { ...percent, chargedTo: 'PASSENGER' })).toEqual({ subtotalXof: 1000, commissionXof: 100, passengerPaysXof: 1100, driverNetXof: 1000 });
  });
  it('commission fixe plafonnée au prix, trajet gratuit sans commission', () => {
    expect(computeAmounts(50, 1, { mode: 'FIXED', value: 200, chargedTo: 'DRIVER' })).toEqual({ subtotalXof: 50, commissionXof: 50, passengerPaysXof: 50, driverNetXof: 0 });
    expect(computeAmounts(0, 2, percent).commissionXof).toBe(0);
    expect(computeAmounts(-5, 1, percent).subtotalXof).toBe(0);
  });
  it('aperçu en français avec espaces insécables', () => {
    expect(previewSentence(1000, percent)).toBe(`Le passager paie ${formatXof(1000)}, tu reçois ${formatXof(900)} après commission (10 %).`);
    expect(previewSentence(0, percent)).toContain('gratuit');
    expect(describeCommission({ mode: 'FIXED', value: 200, chargedTo: 'DRIVER' })).toBe(`200${NBSP}FCFA par réservation`);
    expect(describeCommission({ mode: 'PERCENT', value: 7.5, chargedTo: 'DRIVER' })).toBe('7,5 %');
  });
  it('formatXof : espace insécable avant FCFA, 0 reste « 0 FCFA »', () => {
    expect(formatXof(0)).toBe(`0${NBSP}FCFA`);
    expect(formatXof(12500)).toContain(`${NBSP}FCFA`);
    expect(formatXof(null)).toBe('—');
  });
});


describe('annulation par le passager', () => {
  it('applique le palier selon les heures restantes (réservation acceptée)', () => {
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: 30, policy })).toEqual({ refundXof: 1000, penaltyXof: 0, penaltyPct: 0 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: 5, policy })).toEqual({ refundXof: 900, penaltyXof: 100, penaltyPct: 10 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: 1, policy })).toEqual({ refundXof: 500, penaltyXof: 500, penaltyPct: 50 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 1000, hoursBefore: -3, policy }).penaltyPct).toBe(50);
  });
  it('aucune pénalité tant que le conducteur n’a pas accepté, ni sans paiement', () => {
    expect(refundOnCancel({ status: 'PENDING', paidXof: 1000, hoursBefore: 1, policy })).toEqual({ refundXof: 1000, penaltyXof: 0, penaltyPct: 0 });
    expect(refundOnCancel({ status: 'ACCEPTED', paidXof: 0, hoursBefore: 1, policy })).toEqual({ refundXof: 0, penaltyXof: 0, penaltyPct: 0 });
  });
  it('décrit le barème et calcule les heures restantes', () => {
    expect(describeCancellationPolicy(policy)).toEqual([
      '24 h ou plus avant le départ : annulation gratuite',
      '2 h ou plus avant le départ : 10 % du montant retenus',
      'Moins de 2 h avant le départ : 50 % du montant retenus',
    ]);
    expect(describeCancellationPolicy({ tiers: [{ minHours: 0, penaltyPct: 0 }] })).toEqual(['À tout moment : annulation gratuite']);
    expect(hoursUntil('2026-01-01T12:00:00Z', new Date('2026-01-01T10:30:00Z'))).toBe(1.5);
  });
});


describe('paiement : clé d’idempotence', () => {
  const outcome = (status: PaymentOutcome['status'], bookingStatus = 'PENDING'): PaymentOutcome => ({
    paymentId: 'p', bookingId: 'b', status, bookingStatus, amounts: { subtotalXof: 1, commissionXof: 0, passengerPaysXof: 1, driverNetXof: 1 }, method: 'MTN_MOMO', payerPhoneMasked: null, failureReason: null,
  });
  it('génère des clés conformes au motif de l’API et différentes à chaque tentative', () => {
    const keys = new Set(Array.from({ length: 50 }, () => newIdempotencyKey()));
    expect(keys.size).toBe(50);
    for (const k of keys) expect(k).toMatch(IDEMPOTENCY_PATTERN);
  });
  it('garde la clé tant qu’il n’y a pas d’échec confirmé, en change après un échec', () => {
    const a = startAttempt();
    expect(attemptAfter(a, null)).toBe(a); // réseau coupé : même clé pour la relance
    expect(attemptAfter(a, outcome('HELD'))).toBe(a);
    const next = attemptAfter(a, outcome('FAILED'));
    expect(next.key).not.toBe(a.key);
  });
  it('interprète le résultat', () => {
    expect(viewOf(null)).toBe('idle');
    expect(viewOf(outcome('HELD'))).toBe('confirmed');
    expect(viewOf(outcome('HELD', 'AWAITING_PAYMENT'))).toBe('failed');
    expect(viewOf(outcome('FAILED'))).toBe('failed');
    expect(viewOf(outcome('REFUNDED', 'EXPIRED'))).toBe('refunded');
  });
  it('valide le numéro Mobile Money', () => {
    expect(isValidPayPhone('+229 01 97 00 00 00')).toBe(true);
    expect(isValidPayPhone('0197000000')).toBe(true);
    expect(isValidPayPhone('abc')).toBe(false);
    expect(isValidPayPhone('12')).toBe(false);
  });
});


describe('compte à rebours', () => {
  it('calcule le temps restant sans passer sous zéro', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    expect(remainingMs('2026-01-01T10:15:00Z', now)).toBe(15 * 60_000);
    expect(remainingMs('2026-01-01T09:00:00Z', now)).toBe(0);
    expect(remainingMs(null, now)).toBeNull();
    expect(remainingMs('pas une date', now)).toBeNull();
  });
  it('formate minutes:secondes puis heures', () => {
    expect(formatCountdown(14 * 60_000 + 32_000)).toBe('14:32');
    expect(formatCountdown(5_000)).toBe('00:05');
    expect(formatCountdown(65 * 60_000)).toBe('1 h 05');
  });
});


describe('réservations', () => {
  it('classe les réservations par onglet', () => {
    expect(bucketOf({ status: 'AWAITING_PAYMENT', phase: 'UPCOMING' })).toBe('upcoming');
    expect(bucketOf({ status: 'ACCEPTED', phase: 'CURRENT' })).toBe('upcoming');
    expect(bucketOf({ status: 'ACCEPTED', phase: 'PAST' })).toBe('done');
    for (const s of ['CANCELLED', 'REJECTED', 'EXPIRED'] as const) expect(bucketOf({ status: s, phase: 'UPCOMING' })).toBe('cancelled');
  });
  it('somme les montants payés par trajet, hors échecs', () => {
    expect(paidByTrip([
      { type: 'PAYMENT', status: 'HELD', tripId: 't1', amountXof: 1000 },
      { type: 'PAYMENT', status: 'REFUNDED', tripId: 't1', amountXof: 500 },
      { type: 'PAYMENT', status: 'FAILED', tripId: 't1', amountXof: 900 },
      { type: 'REFUND', status: 'DONE', tripId: 't1', amountXof: 400 },
    ])).toEqual({ t1: 1500 });
  });
  it('trouve la prochaine échéance de paiement', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    const items = [
      { id: 'a', status: 'AWAITING_PAYMENT' as const, expiresAt: '2026-01-01T10:20:00Z' },
      { id: 'b', status: 'AWAITING_PAYMENT' as const, expiresAt: '2026-01-01T10:05:00Z' },
      { id: 'c', status: 'AWAITING_PAYMENT' as const, expiresAt: '2026-01-01T09:00:00Z' },
      { id: 'd', status: 'PENDING' as const, expiresAt: '2026-01-01T10:01:00Z' },
    ];
    expect(nextPaymentDue(items, now)?.id).toBe('b');
    expect(nextPaymentDue([], now)).toBeNull();
  });
});

