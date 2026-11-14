import { describe, expect, it } from 'vitest';
import { buildNewTrip, buildTripUpdate, parseFare, type TripFormState } from '@/lib/trip-payload';
import { readMobile, webBody } from './helpers/mobile-parity';

describe('copie fidèle du module des trajets du mobile', () => {
  it('lib/trip-payload.ts', () => {
    const mobile = readMobile('trips/payload.ts')
      .replace(/from '\.\.\/api\/features'/g, "from './endpoints-features'")
      .replace(/from '\.\.\/api\/types'/g, "from './api-types'")
      .replace(/from '\.\.\/lib\/input'/g, "from './input'")
      .replace(/from '\.\.\/ui\/PlaceField'/g, "from './places'");
    expect(webBody('lib/trip-payload.ts')).toBe(mobile);
  });
});

// ---- Tests du mobile repris tels quels
describe('publication : prix libre, brouillon, publication', () => {
  const now = new Date('2026-03-10T08:00:00Z');
  const state = (over: Partial<TripFormState> = {}): TripFormState => ({
    origin: { label: 'Cotonou', location: { lat: 6.37, lng: 2.39 } }, destination: { label: 'Porto-Novo', location: { lat: 6.49, lng: 2.63 } },
    departureAt: new Date('2026-03-10T10:00:00Z'), vehicle: { id: 'v1', seats: 3 }, seats: 4, detour: 10, fare: '1500', notes: ' ', preferences: {}, waypoints: [], declared: true, ...over,
  });
  it('accepte tout prix entier, y compris 0 et les montants élevés (aucun plafond)', () => {
    expect(parseFare('0')).toBe(0);
    expect(parseFare('250 000')).toBe(250000);
    expect(parseFare('')).toBeUndefined();
    expect(parseFare('12,5')).toBeNull();
    const free = buildNewTrip(state({ fare: '0' }), false, now);
    expect(free.ok && free.value.fareXof).toBe(0);
    const high = buildNewTrip(state({ fare: '1500000' }), false, now);
    expect(high.ok && high.value.fareXof).toBe(1500000);
  });
  it('limite les places au véhicule et n’envoie que ce qui est renseigné', () => {
    const r = buildNewTrip(state({ preferences: { smoking: false }, waypoints: [{ label: 'Abomey-Calavi', location: { lat: 6.45, lng: 2.35 } }] }), false, now);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.seats).toBe(3);
      expect(r.value.notes).toBeUndefined();
      expect(r.value.draft).toBeUndefined();
      expect(r.value.preferences).toEqual({ smoking: false });
      expect(r.value.waypoints).toEqual([{ label: 'Abomey-Calavi', lat: 6.45, lng: 2.35 }]);
    }
  });
  it('un brouillon accepte un prix absent et un départ passé ; la publication les refuse', () => {
    const draft = buildNewTrip(state({ fare: '', departureAt: new Date('2026-03-01T10:00:00Z') }), true, now);
    expect(draft.ok && draft.value.draft).toBe(true);
    expect(buildNewTrip(state({ fare: '' }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('prix') });
    expect(buildNewTrip(state({ departureAt: new Date('2026-03-10T08:01:00Z') }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('futur') });
    expect(buildNewTrip(state({ departureAt: new Date('2027-03-10T08:00:00Z') }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('90 jours') });
  });
  it('refuse les cas incomplets', () => {
    expect(buildNewTrip(state({ vehicle: undefined }), true, now)).toMatchObject({ ok: false });
    expect(buildNewTrip(state({ origin: null }), true, now)).toMatchObject({ ok: false });
    expect(buildNewTrip(state({ declared: false }), true, now)).toMatchObject({ ok: false });
    expect(buildNewTrip(state({ fare: 'abc' }), true, now)).toMatchObject({ ok: false, error: expect.stringContaining('Prix invalide') });
    expect(buildNewTrip(state({ regular: true, weekdays: [] }), false, now)).toMatchObject({ ok: false, error: expect.stringContaining('jour') });
  });
  it('modification : prix libre, départ futur exigé hors brouillon', () => {
    const base = { departureAt: new Date('2026-03-10T10:00:00Z'), seats: 2, detour: 10, fare: '0', notes: ' x ', preferences: { pets: true } };
    const ok = buildTripUpdate(base, false, now);
    expect(ok.ok && ok.value).toMatchObject({ fareXof: 0, notes: 'x', preferences: { pets: true } });
    expect(buildTripUpdate({ ...base, departureAt: new Date('2026-03-01T10:00:00Z') }, false, now).ok).toBe(false);
    expect(buildTripUpdate({ ...base, departureAt: new Date('2026-03-01T10:00:00Z') }, true, now).ok).toBe(true);
    expect(buildTripUpdate({ ...base, fare: 'x' }, true, now).ok).toBe(false);
  });
});

