import { inQuietHours, quietEnd } from '../notifications/notification-rules';
import { endOfBeninDay, searchWindow, selectCandidates } from '../replacement/replacement.rules';
import { occurrencesBetween } from '../trips/recurrence';

const rule = { weekdays: [1, 2, 3, 4, 5, 6, 7], departureTime: '07:30', validFrom: new Date('2026-01-01T00:00:00Z'), validUntil: null };

describe('règles horaires par fuseau', () => {
  describe('trajets récurrents', () => {
    it('par défaut : 07h30 au Bénin = 06h30 UTC (comportement historique)', () => {
      const [first] = occurrencesBetween(rule, new Date('2026-03-01T00:00:00Z'), 1);
      expect(first.toISOString()).toBe('2026-03-01T06:30:00.000Z');
    });

    it('suit le fuseau du pays', () => {
      const [abidjan] = occurrencesBetween(rule, new Date('2026-03-01T00:00:00Z'), 1, 'Africa/Abidjan');
      expect(abidjan.toISOString()).toBe('2026-03-01T07:30:00.000Z');
      const [douala] = occurrencesBetween(rule, new Date('2026-03-01T00:00:00Z'), 1, 'Africa/Douala');
      expect(douala.toISOString()).toBe('2026-03-01T06:30:00.000Z');
    });

    it('le jour local peut différer du jour UTC', () => {
      // 23h30 UTC le 1er = 00h30 le 2 à Porto-Novo : la première occurrence est celle du 2.
      const [first] = occurrencesBetween(rule, new Date('2026-03-01T23:30:00Z'), 1);
      expect(first.toISOString()).toBe('2026-03-02T06:30:00.000Z');
    });
  });

  describe('plage silencieuse', () => {
    const q = { startHour: 22, endHour: 6 };
    it('22h–6h : 22h30 UTC est dans la plage à Abidjan mais 23h30 locale à Porto-Novo aussi', () => {
      expect(inQuietHours(new Date('2026-03-01T21:30:00Z'), q)).toBe(true); // 22h30 locale (Bénin)
      expect(inQuietHours(new Date('2026-03-01T21:30:00Z'), q, 'Africa/Abidjan')).toBe(false); // 21h30 locale
    });
    it('la fin de plage dépend du fuseau', () => {
      const now = new Date('2026-03-01T23:00:00Z');
      expect(quietEnd(now, q)?.toISOString()).toBe('2026-03-02T05:00:00.000Z'); // 6h Bénin
      expect(quietEnd(now, q, 'Africa/Abidjan')?.toISOString()).toBe('2026-03-02T06:00:00.000Z');
    });
  });

  describe('remplacement', () => {
    it('fin de journée locale selon le pays', () => {
      expect(endOfBeninDay(new Date('2026-03-01T10:00:00Z')).toISOString()).toBe('2026-03-01T22:59:59.999Z');
      expect(endOfBeninDay(new Date('2026-03-01T10:00:00Z'), 'Africa/Abidjan').toISOString()).toBe('2026-03-01T23:59:59.999Z');
    });

    it('fenêtre de recherche et candidats au même jour local', () => {
      const initial = new Date('2026-03-01T10:00:00Z');
      const w = searchWindow(initial, new Date('2026-03-01T08:00:00Z'), 'Africa/Abidjan');
      expect(w).not.toBeNull();
      const results = [
        { tripId: 'a', departureAt: '2026-03-01T23:30:00Z', seatsAvailable: 2, fareXof: 0 }, // même jour à Abidjan, lendemain à Porto-Novo
      ];
      const ctx = { originalTripId: 'x', originalDeparture: initial, seats: 1, excludeTripIds: new Set<string>(), freeOnly: false };
      expect(selectCandidates(results, { ...ctx, timeZone: 'Africa/Abidjan' })).toHaveLength(1);
      expect(selectCandidates(results, ctx)).toHaveLength(0);
    });
  });
});
