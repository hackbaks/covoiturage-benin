import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { formatDateTime } from '@/lib/datetime';
import { fromInputValues, toInputValues } from '@/lib/wallclock';

describe('Heure du Bénin dans les champs date et heure', () => {
  it('07:30 à Cotonou est 06:30 UTC, quel que soit le fuseau du navigateur', () => {
    expect(fromInputValues('2026-11-20', '07:30')?.toISOString()).toBe('2026-11-20T06:30:00.000Z');
    expect(toInputValues(new Date('2026-11-20T06:30:00.000Z'))).toEqual({ date: '2026-11-20', time: '07:30' });
  });

  it('passe correctement minuit (23:30 UTC = 00:30 le lendemain au Bénin)', () => {
    expect(toInputValues(new Date('2026-11-20T23:30:00.000Z'))).toEqual({ date: '2026-11-21', time: '00:30' });
    expect(fromInputValues('2026-11-21', '00:30')?.toISOString()).toBe('2026-11-20T23:30:00.000Z');
  });

  it('refuse les saisies vides ou impossibles', () => {
    for (const [d, t] of [['', '07:30'], ['2026-11-20', ''], ['2026-02-31', '07:30'], ['2026-11-20', '25:00'], ['2026-11-20', '07:61'], ['20/11/2026', '07:30'], ['2026-13-01', '07:30']]) {
      expect(fromInputValues(d, t), `${d} ${t}`).toBeNull();
    }
  });

  it('aller-retour sans perte sur tous les quarts d’heure d’une journée', () => {
    for (let m = 0; m < 24 * 60; m += 15) {
      const t = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      const d = fromInputValues('2026-11-20', t)!;
      expect(toInputValues(d)).toEqual({ date: '2026-11-20', time: t });
    }
  });
});

describe('Champ date et heure', () => {
  const value = new Date('2026-11-20T06:30:00.000Z');

  it('affiche la valeur lisible comme le mobile et deux champs natifs étiquetés', () => {
    const html = renderToStaticMarkup(<DateTimeField label="Départ souhaité" value={value} onChange={() => undefined} />);
    expect(html).toContain(formatDateTime(value));
    expect(html).toContain('type="date"');
    expect(html).toContain('type="time"');
    expect(html).toContain('value="2026-11-20"');
    expect(html).toContain('value="07:30"');
    expect(html).toContain('>Jour</label>');
    expect(html).toContain('>Heure</label>');
  });

  it('interdit les jours passés avec la date minimale', () => {
    const html = renderToStaticMarkup(<DateTimeField label="Départ" value={value} onChange={() => undefined} minimum={new Date('2026-11-18T10:00:00.000Z')} />);
    expect(html).toContain('min="2026-11-18"');
  });
});
