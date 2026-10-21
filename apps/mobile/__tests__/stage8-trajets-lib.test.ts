import { AxiosError } from 'axios';
import { bookingModeLabel } from '../src/lib/booking-mode';
import { othersOf, pendingOf, remainingSeatsLabel, seatSummary, trustLine } from '../src/trips/driverTrip';
import { buildNewTrip, buildTripUpdate, TripFormState } from '../src/trips/payload';
import { corridorLabel, corridorSelector, currencyLabel, defaultBookingMode, fareCapRejection, formatMoney, knownFareCap, pickCountry } from '../src/trips/policy';

const now = new Date('2026-03-10T08:00:00Z');
const state = (over: Partial<TripFormState> = {}): TripFormState => ({
  origin: { label: 'Cotonou', location: { lat: 6.37, lng: 2.39 } },
  destination: { label: 'Porto-Novo', location: { lat: 6.49, lng: 2.63 } },
  departureAt: new Date('2026-03-10T10:00:00Z'), vehicle: { id: 'v1', seats: 3 }, seats: 2, detour: 10, fare: '1000', notes: '', preferences: {}, waypoints: [], declared: true, ...over,
});
const corridor = (id: string, max: number | null) => ({ id, displayOrder: 0, maxFareXof: max, origin: { id: 'a', name: 'Cotonou', slug: 'cotonou', lat: 0, lng: 0 }, destination: { id: 'b', name: 'Porto-Novo', slug: 'porto-novo', lat: 0, lng: 0 } });

describe('charge utile de création', () => {
  it('sans nouveau champ, rien ne change (mode et corridor absents)', () => {
    const r = buildNewTrip(state(), false, now);
    expect(r.ok && r.value.bookingMode).toBeUndefined();
    expect(r.ok && r.value.corridorId).toBeUndefined();
  });
  it('envoie le mode et le corridor choisis ; corridor vide = détection automatique', () => {
    const r = buildNewTrip(state({ bookingMode: 'MANUAL', corridorId: 'c1' }), false, now);
    expect(r.ok && r.value).toMatchObject({ bookingMode: 'MANUAL', corridorId: 'c1' });
    const auto = buildNewTrip(state({ bookingMode: 'AUTOMATIC', corridorId: '' }), false, now);
    expect(auto.ok && auto.value.corridorId).toBeUndefined();
  });
});

describe('charge utile de modification', () => {
  const base = { departureAt: new Date('2026-03-10T10:00:00Z'), seats: 2, detour: 10, fare: '500', notes: '', preferences: {} };
  const current = { bookingMode: 'AUTOMATIC' as const, departureAt: new Date('2026-03-10T10:00:00Z'), fareXof: 500, maxDetourMin: 10 };
  it('n’envoie que le mode quand il est seul à changer (prix et horaire figés par les réservations)', () => {
    const r = buildTripUpdate({ ...base, bookingMode: 'MANUAL' }, false, now, current);
    expect(r.ok && r.value).toEqual({ seats: 2, notes: '', preferences: {}, bookingMode: 'MANUAL' });
  });
  it('ne renvoie pas le mode inchangé', () => {
    const r = buildTripUpdate({ ...base, bookingMode: 'AUTOMATIC' }, false, now, current);
    expect(r.ok && 'bookingMode' in r.value).toBe(false);
  });
  it('envoie un prix modifié', () => {
    const r = buildTripUpdate({ ...base, fare: '700' }, false, now, current);
    expect(r.ok && r.value.fareXof).toBe(700);
  });
});

describe('plafond, devise, corridor', () => {
  it('devise : FCFA pour XOF, sinon le code', () => {
    expect(currencyLabel('XOF')).toBe('FCFA');
    expect(currencyLabel(undefined)).toBe('FCFA');
    expect(currencyLabel('GHS')).toBe('GHS');
    expect(formatMoney(3500, 'XOF')).toMatch(/^3\s500\sFCFA$/);
    expect(formatMoney(3500, 'GHS')).toMatch(/^3\s500\sGHS$/);
  });
  it('plafond connu seulement s’il est actif et porté par le corridor, ou renvoyé par l’API', () => {
    const policy = { enabled: true, perKmXof: 50, marginPct: 10 };
    expect(knownFareCap(policy, corridor('c', 3500))).toBe(3500);
    expect(knownFareCap({ ...policy, enabled: false }, corridor('c', 3500))).toBeNull();
    expect(knownFareCap(policy, corridor('c', null))).toBeNull();
    expect(knownFareCap(policy, undefined)).toBeNull();
    expect(knownFareCap(undefined, undefined, 4000)).toBe(4000);
  });
  it('rejet serveur : message de l’API et plafond', () => {
    const err = new AxiosError('x', '422', undefined, undefined, { status: 422, data: { code: 'FARE_ABOVE_CAP', message: 'Le prix dépasse 3 500 FCFA.', capXof: 3500 } } as never);
    expect(fareCapRejection(err)).toEqual({ message: 'Le prix dépasse 3 500 FCFA.', capXof: 3500 });
    const other = new AxiosError('x', '400', undefined, undefined, { status: 400, data: { message: 'non' } } as never);
    expect(fareCapRejection(other)).toBeNull();
    expect(fareCapRejection(new Error('x'))).toBeNull();
  });
  it('mode par défaut : suit l’acceptation automatique du profil', () => {
    expect(defaultBookingMode(true)).toBe('AUTOMATIC');
    expect(defaultBookingMode(false)).toBe('MANUAL');
    expect(defaultBookingMode(undefined)).toBe('AUTOMATIC');
  });
  it('sélecteur de corridor : masqué sans corridor ouvert, facultatif ou obligatoire selon le pays', () => {
    expect(corridorSelector([corridor('c', null)], false)).toEqual({ visible: true, required: false });
    expect(corridorSelector([], true)).toEqual({ visible: false, required: false });
    expect(corridorSelector(undefined).visible).toBe(false);
    expect(corridorSelector([]).visible).toBe(false);
    expect(corridorSelector([corridor('c', null)])).toEqual({ visible: true, required: false });
    expect(corridorSelector([corridor('c', null)], true).required).toBe(true);
    expect(corridorLabel(corridor('c', null))).toBe('Cotonou → Porto-Novo');
  });
  it('pays : celui du trajet ou du profil, jamais « l’unique pays ouvert »', () => {
    const a = { id: '1', isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo' };
    const b = { ...a, id: '2', isoCode: 'TG' };
    expect(pickCountry([a], null)).toBeNull();
    expect(pickCountry([a], undefined)).toBeNull();
    expect(pickCountry([a, b], null)).toBeNull();
    expect(pickCountry([a, b], '2')).toBe(b);
  });
});

describe('détail conducteur', () => {
  it('places et demandes', () => {
    expect(seatSummary(3, 2)).toEqual({ booked: 1, remaining: 2, ratio: 1 / 3 });
    expect(remainingSeatsLabel(0)).toBe('Complet');
    expect(remainingSeatsLabel(1)).toBe('1 place restante');
    expect(remainingSeatsLabel(2)).toBe('2 places restantes');
    const l = [{ status: 'PENDING' as const }, { status: 'ACCEPTED' as const }];
    expect(pendingOf(l)).toHaveLength(1);
    expect(othersOf(l)).toHaveLength(1);
  });
  it('résumé de confiance sans donnée inventée', () => {
    expect(trustLine(undefined)).toMatch(/indisponibles/);
    expect(trustLine({ average: null, count: 0 })).toMatch(/Pas encore/);
    expect(trustLine({ average: 4.5, count: 4 })).toContain('4');
  });
  it('libellés du mode', () => {
    expect(bookingModeLabel('MANUAL')).toBe('Sur demande');
    expect(bookingModeLabel(undefined)).toBe('Confirmation immédiate');
  });
});
