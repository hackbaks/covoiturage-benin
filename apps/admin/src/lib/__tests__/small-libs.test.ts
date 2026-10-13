import { describe, expect, it } from 'vitest';
import { layoutBars } from '../chart';
import { csvCell, toCsv } from '../csv';
import { isSafeFileUrl, isUuid, pickVehicleFileUrl, relayedContentType } from '../file-proxy';
import { countLabel } from '../format';
import { paymentHref } from '../payment-lookup';
import { maskPhone } from '../phone';
import { REASON_RULES, readReason, validateReason } from '../reason';
import { priceLabel, tripDisplayStatus } from '../trips';

const ID = '3f2b8c1e-0a4d-4f5e-9b6a-1c2d3e4f5a6b';

describe('csv', () => {
  it('neutralise les formules et échappe guillemets et séparateurs', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('+33')).toBe("'+33");
    expect(csvCell('@a')).toBe("'@a");
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(12)).toBe('12');
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
    expect(csvCell(new Date('2026-01-01T00:00:00Z'))).toBe('2026-01-01T00:00:00.000Z');
  });
  it('produit un en-tête, des lignes et un BOM', () => {
    const out = toCsv(['a', 'b'], [{ a: 1, b: 'x' }, { a: 2 }]);
    expect(out.startsWith('﻿')).toBe(true);
    expect(out).toContain('a,b\r\n1,x\r\n2,\r\n');
  });
});

describe('maskPhone', () => {
  it('ne garde que l’indicatif et les deux derniers chiffres', () => {
    expect(maskPhone('+22997000001')).toBe('+229 •• •• •• 01');
    expect(maskPhone('+229 97 00 00 01')).not.toContain('9700');
  });
  it('masque entièrement un numéro illisible et tolère l’absence', () => {
    expect(maskPhone('12')).toBe('••••');
    expect(maskPhone(null)).toBe('—');
  });
});

describe('validateReason', () => {
  it('exige un motif de la longueur demandée, espaces rognés', () => {
    expect(validateReason('')).toMatch(/obligatoire/);
    expect(validateReason('   ')).toMatch(/obligatoire/);
    expect(validateReason(undefined)).toMatch(/obligatoire/);
    expect(validateReason('ab')).toMatch(/au moins 3/);
    expect(validateReason('abc')).toBeNull();
    expect(validateReason(' abc ')).toBeNull();
    expect(validateReason('abcd', REASON_RULES.review)).toMatch(/au moins 5/);
    expect(validateReason('x'.repeat(301), REASON_RULES.review)).toMatch(/300/);
  });
  it('readReason lit le champ ou lève une erreur lisible', () => {
    const f = new FormData();
    f.set('reason', '  Document illisible ');
    expect(readReason(f)).toBe('Document illisible');
    expect(() => readReason(new FormData())).toThrow(/obligatoire/);
  });
});

describe('file-proxy', () => {
  it('reconnaît un UUID', () => {
    expect(isUuid(ID)).toBe(true);
    expect(isUuid('../etc/passwd')).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });
  it('ne suit que des liens http(s)', () => {
    expect(isSafeFileUrl('https://stockage.exemple/doc?sig=1')).toBe(true);
    expect(isSafeFileUrl('http://localhost:9000/doc')).toBe(true);
    for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'pas une url', 42, null]) expect(isSafeFileUrl(bad)).toBe(false);
  });
  it('sert en ligne seulement images et PDF', () => {
    expect(relayedContentType('image/png; charset=x')).toEqual({ type: 'image/png', inline: true });
    expect(relayedContentType('application/pdf')).toEqual({ type: 'application/pdf', inline: true });
    expect(relayedContentType('text/html')).toEqual({ type: 'application/octet-stream', inline: false });
    expect(relayedContentType(null)).toEqual({ type: 'application/octet-stream', inline: false });
  });
  it('retrouve le lien d’un fichier de véhicule et refuse un lien dangereux', () => {
    const detail = { photos: [{ id: 'p1', url: 'https://s/p1' }], documents: [{ id: 'd1', url: 'javascript:x' }] };
    expect(pickVehicleFileUrl(detail, 'p1')).toBe('https://s/p1');
    expect(pickVehicleFileUrl(detail, 'd1')).toBeNull();
    expect(pickVehicleFileUrl(detail, 'zz')).toBeNull();
    expect(pickVehicleFileUrl(null, 'p1')).toBeNull();
  });
});

describe('layoutBars', () => {
  it('met les barres à l’échelle de la plus grande valeur', () => {
    const l = layoutBars([{ label: 'a', value: 100 }, { label: 'b', value: 50 }], 200, 100, 10);
    expect(l.max).toBe(100);
    expect(l.bars[0]).toMatchObject({ height: 100, y: 0 });
    expect(l.bars[1]).toMatchObject({ height: 50, y: 50 });
    expect(l.bars[1].x).toBeGreaterThan(l.bars[0].x);
  });
  it('traite valeurs nulles, négatives ou illisibles comme zéro, et une série vide', () => {
    const l = layoutBars([{ label: 'a', value: 0 }, { label: 'b', value: -5 }, { label: 'c', value: Number.NaN }]);
    expect(l.bars.every((b) => b.height === 0)).toBe(true);
    expect(layoutBars([])).toMatchObject({ bars: [], max: 0 });
  });
});

describe('trajets, files et liens', () => {
  it('un trajet programmé sans place est « Complet »', () => {
    expect(tripDisplayStatus('SCHEDULED', 0)).toBe('FULL');
    expect(tripDisplayStatus('SCHEDULED', 2)).toBe('SCHEDULED');
    expect(tripDisplayStatus('CANCELLED', 0)).toBe('CANCELLED');
    expect(tripDisplayStatus('DRAFT', undefined)).toBe('DRAFT');
  });
  it('prix : gratuit, inconnu ou montant', () => {
    const f = (n: number) => `${n} F`;
    expect(priceLabel(0, f)).toBe('Gratuit');
    expect(priceLabel(null, f)).toBe('—');
    expect(priceLabel(1500, f)).toBe('1500 F');
  });
  it('une file au plafond s’affiche « 100+ »', () => {
    expect(countLabel(99, 100)).toBe('99');
    expect(countLabel(100, 100)).toBe('100+');
  });
  it('paymentHref n’ouvre qu’un UUID', () => {
    expect(paymentHref(ID)).toBe(`/finance/payments/${ID}`);
    expect(paymentHref('abc')).toBeNull();
    expect(paymentHref(undefined)).toBeNull();
  });
});
