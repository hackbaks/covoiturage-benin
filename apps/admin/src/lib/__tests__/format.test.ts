import { describe, expect, it } from 'vitest';
import { displayName, formatDateTime, formatRate, formatXof, label, STATUS_LABELS } from '../format';

describe('formatRate', () => {
  it("affiche « — » quand il n'y a pas de données, et non 0 %", () => {
    expect(formatRate(null)).toBe('—');
    expect(formatRate(undefined)).toBe('—');
    expect(formatRate(0)).toBe('0 %');
  });

  it('arrondit au dixième de pour cent', () => {
    expect(formatRate(0.8333)).toBe('83.3 %');
    expect(formatRate(1)).toBe('100 %');
  });
});

describe('formatDateTime', () => {
  it("utilise l'heure du Bénin (UTC+1)", () => {
    expect(formatDateTime('2026-10-12T06:30:00Z')).toContain('07:30');
  });

  it('tolère les valeurs absentes ou illisibles', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('pas une date')).toBe('—');
  });
});

describe('formatXof', () => {
  it('sépare les milliers', () => {
    expect(formatXof(1500)).toMatch(/^1\s?500 FCFA$/);
    expect(formatXof(null)).toBe('—');
  });
});

describe('displayName / label', () => {
  it("compose le nom, sans jamais afficher un identifiant", () => {
    expect(displayName({ firstName: 'Awa', lastName: 'K.' })).toBe('Awa K.');
    expect(displayName({ firstName: 'Awa' })).toBe('Awa');
    expect(displayName({ firstName: null, lastName: null })).toBe('Sans nom');
    expect(displayName(null)).toBe('Sans nom');
  });

  it('traduit les statuts et garde la valeur brute si inconnue', () => {
    expect(label(STATUS_LABELS, 'UNDER_REVIEW')).toBe('En cours de vérification');
    expect(label(STATUS_LABELS, 'AUTRE')).toBe('AUTRE');
    expect(label(STATUS_LABELS, null)).toBe('—');
  });
});
