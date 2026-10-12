import { isValidTime, occurrencesBetween } from './recurrence';

// Lundi 12 octobre 2026 (UTC) = 08:00 heure du Bénin.
const monday = new Date('2026-10-12T07:00:00Z');

describe('occurrencesBetween', () => {
  it('génère les jours demandés à l’heure locale (UTC+1)', () => {
    const rule = { weekdays: [1, 3], departureTime: '07:30', validFrom: new Date(0), validUntil: null };
    const res = occurrencesBetween(rule, new Date('2026-10-11T00:00:00Z'), 7).map((d) => d.toISOString());
    expect(res).toEqual(['2026-10-12T06:30:00.000Z', '2026-10-14T06:30:00.000Z']);
  });

  it('ignore une occurrence déjà passée aujourd’hui', () => {
    const rule = { weekdays: [1], departureTime: '07:30', validFrom: new Date(0), validUntil: null };
    // Il est 08:00 locale : le départ de 07:30 est passé, le suivant est lundi prochain (hors fenêtre de 7 jours).
    expect(occurrencesBetween(rule, monday, 7)).toEqual([]);
    expect(occurrencesBetween(rule, monday, 8)).toHaveLength(1);
  });

  it('respecte la période de validité', () => {
    const rule = {
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      departureTime: '18:00',
      validFrom: new Date('2026-10-13T00:00:00Z'),
      validUntil: new Date('2026-10-14T23:59:00Z'),
    };
    expect(occurrencesBetween(rule, monday, 7)).toHaveLength(2);
  });

  it('gère le dimanche (ISO 7) et le passage de minuit local', () => {
    const rule = { weekdays: [7], departureTime: '00:30', validFrom: new Date(0), validUntil: null };
    const res = occurrencesBetween(rule, monday, 7);
    expect(res.map((d) => d.toISOString())).toEqual(['2026-10-17T23:30:00.000Z']);
  });
});

describe('isValidTime', () => {
  it.each([['07:30', true], ['23:59', true], ['24:00', false], ['7:30', false], ['12:60', false]])('%s → %s', (v, ok) => {
    expect(isValidTime(v as string)).toBe(ok);
  });
});
