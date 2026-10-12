import { describe, expect, it } from 'vitest';
import { parseEmergencyLines, settingValue } from '../settings-form';

const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
};

describe('parseEmergencyLines', () => {
  it('lit « Libellé ; numéro », ignore les lignes vides et les espaces du numéro', () => {
    expect(parseEmergencyLines('Police ; 117\n\n  Pompiers;118  \r\nUrgence médicale ; +229 112')).toEqual([
      { label: 'Police', number: '117' },
      { label: 'Pompiers', number: '118' },
      { label: 'Urgence médicale', number: '+229112' },
    ]);
  });

  it('refuse une ligne sans séparateur', () => {
    expect(() => parseEmergencyLines('Police 117')).toThrow(/Format attendu/);
    expect(() => parseEmergencyLines('; 117')).toThrow();
  });
});

describe('settingValue', () => {
  it('convertit les nombres, virgule décimale comprise', () => {
    expect(settingValue('fare', form({ perKmXof: '50', minXof: '300', maxXof: '5000', capMultiplier: '1,25' }))).toEqual({
      perKmXof: 50, minXof: 300, maxXof: 5000, capMultiplier: 1.25,
    });
    expect(settingValue('limits.tripsPer24h', form({ value: '6' }))).toBe(6);
  });

  it('refuse une clé inconnue', () => {
    expect(() => settingValue('autre', form({}))).toThrow('Paramètre inconnu');
  });

  it("transmet NaN pour une valeur illisible : c'est l'API qui refuse (400), pas un 0 silencieux", () => {
    expect(Number.isNaN(settingValue('limits.tripsPer24h', form({ value: 'beaucoup' })) as number)).toBe(true);
  });
});
