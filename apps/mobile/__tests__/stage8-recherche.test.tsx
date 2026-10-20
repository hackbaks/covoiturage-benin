import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null, DateTimePickerAndroid: { open: jest.fn() } }));
jest.mock('../src/api', () => {
  const m = require('../test-utils/setup').createApiMock();
  m.searchTripsByBookingMode = jest.fn();
  return m;
});
jest.mock('../src/auth/store', () => ({ useAuth: (select?: (s: unknown) => unknown) => { const s = { user: { id: 'me' } }; return select ? select(s) : s; } }));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import Results from '../app/results';
import ReservationDone from '../app/reserver/[tripId]';
import TripDetail from '../app/trip/[id]';
import { filterToMode, modeBadge, modeToFilter, parseMode, reservationOutcome, bookingHint } from '../src/search/mode';
import { formatXof } from '../src/lib/format';
import { formatMoney } from '../src/search/money';
import { EMPTY_FILTERS, activeFilterCount, toFilterParams } from '../src/lib/search';
import { future, quote, renderWithClient } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { router, useLocalSearchParams } = routerModule as unknown as { router: { push: jest.Mock; replace: jest.Mock }; useLocalSearchParams: jest.Mock };

describe('logique du mode de réservation', () => {
  it('convertit filtre et mode', () => {
    expect(filterToMode('ALL')).toBeNull();
    expect(filterToMode('MANUAL')).toBe('MANUAL');
    expect(modeToFilter(null)).toBe('ALL');
    expect(parseMode('AUTOMATIC')).toBe('AUTOMATIC');
    expect(parseMode('x')).toBeNull();
  });
  it('pastille : libellé et teinte', () => {
    expect(modeBadge('AUTOMATIC')).toEqual({ text: 'Confirmation immédiate', tone: 'good' });
    expect(modeBadge('MANUAL')).toEqual({ text: 'Sur demande', tone: 'neutral' });
    expect(modeBadge(undefined)).toBeNull();
  });
  it('message de fin selon l’état réel', () => {
    expect(reservationOutcome('ACCEPTED', 'AUTOMATIC').title).toBe('Réservation confirmée');
    expect(reservationOutcome('PENDING', 'MANUAL').title).toBe('Demande envoyée au conducteur');
    expect(reservationOutcome('PENDING', 'AUTOMATIC').title).toBe('Demande envoyée au conducteur');
  });
  it('texte d’aide', () => {
    expect(bookingHint('AUTOMATIC', true)).toMatch(/confirmée dès le paiement/);
    expect(bookingHint('MANUAL', false)).toMatch(/qu’à son acceptation/);
  });
  it('filtres : le mode compte et part en paramètre', () => {
    const d = { ...EMPTY_FILTERS, bookingMode: 'MANUAL' as const };
    expect(activeFilterCount(d)).toBe(1);
    expect(toFilterParams(d, new Date()).bookingMode).toBe('MANUAL');
    expect(toFilterParams(EMPTY_FILTERS, new Date()).bookingMode).toBeUndefined();
  });
  it('devise : FCFA par défaut, sinon le code du pays', () => {
    expect(formatMoney(2500)).toBe(formatXof(2500));
    expect(formatMoney(2500, 'XOF')).toBe(formatXof(2500));
    expect(formatMoney(2500, 'GHS')).toBe('2 500 GHS');
    expect(formatMoney(null, 'GHS')).toBe('—');
  });
});

const result = (over: Record<string, unknown> = {}) => ({
  tripId: 't1', score: 90, factors: [], detourMin: 3, departureAt: future(120), originLabel: 'Cotonou', destinationLabel: 'Porto-Novo',
  origin: { lat: 1, lng: 1 }, destination: { lat: 2, lng: 2 }, seatsAvailable: 3, fareXof: 1000, totalFareXof: 1000, seatsRequested: 1, bookingMode: 'MANUAL',
  driver: { id: 'd1', firstName: 'Awa', verified: true, identityVerified: true, rating: 4.6, ratingCount: 12 }, vehicle: null, ...over,
});

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  for (const m of [router.push, router.replace]) m.mockClear();
  api.getAvailableSeats.mockResolvedValue({ tripId: 't1', status: 'SCHEDULED', seatsTotal: 4, seatsAvailable: 3, full: false, bookable: true, asOf: '' });
});

describe('résultats : mode de réservation', () => {
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ oLabel: 'Cotonou', oLat: '6.37', oLng: '2.39', dLabel: 'Porto-Novo', dLat: '6.49', dLng: '2.63', at: new Date(Date.now() + 3_600_000).toISOString(), seats: '1' });
    api.searchTripsV2.mockResolvedValue({ results: [result()], canCreateAlert: false });
    api.searchTripsByBookingMode.mockResolvedValue({ results: [result({ bookingMode: 'AUTOMATIC' })], canCreateAlert: false });
  });
  it('affiche la pastille du mode et appelle la recherche existante sans filtre', async () => {
    await renderWithClient(<Results />);
    expect((await screen.findAllByText('Sur demande')).length).toBeGreaterThan(0);
    expect(api.searchTripsByBookingMode).not.toHaveBeenCalled();
  });
  it('le filtre de mode relance la recherche avec bookingMode', async () => {
    await renderWithClient(<Results />);
    await screen.findByText('Conducteur vérifié');
    await fireEvent.press(screen.getAllByText('Confirmation immédiate')[0]);
    await waitFor(() => expect(api.searchTripsByBookingMode).toHaveBeenCalled());
    expect(api.searchTripsByBookingMode.mock.calls[0][0]).toMatchObject({ bookingMode: 'AUTOMATIC' });
  });
});

describe('fiche trajet : réservation et annulation', () => {
  const trip = (over: Record<string, unknown> = {}) => ({
    id: 't1', driverId: 'd1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: future(180), seatsTotal: 4, seatsAvailable: 3, status: 'SCHEDULED', fareXof: 1000, notes: null,
    bookingMode: 'AUTOMATIC', currencyCode: 'XOF', vehicle: null, driver: { id: 'd1', firstName: 'Awa', verified: true, rating: 4.5, ratingCount: 8 }, ...over,
  });
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ id: 't1', seats: '1' });
    api.getTrip.mockResolvedValue(trip());
    api.getQuote.mockResolvedValue(quote({ paymentRequired: false, priceXof: 0, subtotalXof: 0, commissionXof: 0, passengerPaysXof: 0, driverNetXof: 0 }));
    api.getReputation.mockResolvedValue({ rating: 4.5, ratingCount: 8, completedTripsAsDriver: 2, comments: [] });
    api.getCancellationPolicy.mockResolvedValue({ tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 0, penaltyPct: 50 }], version: 3 });
  });
  it('explique le mode et replie les règles d’annulation', async () => {
    await renderWithClient(<TripDetail />);
    expect(await screen.findByText('Votre place est confirmée dès le paiement.')).toBeTruthy();
    expect(screen.getByText('Confirmation immédiate')).toBeTruthy();
    expect(screen.queryByText(/en vigueur aujourd’hui/)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Règles d’annulation'));
    expect(await screen.findByText(/en vigueur aujourd’hui/)).toBeTruthy();
    expect(screen.getByText(/24 h ou plus avant le départ : annulation gratuite/)).toBeTruthy();
  });
  it('mode immédiat gratuit : « Réserver » mène à la confirmation', async () => {
    api.createReservation.mockResolvedValue({ id: 'b1', status: 'ACCEPTED' });
    await renderWithClient(<TripDetail />);
    await fireEvent.press(await screen.findByLabelText('Réserver'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/reserver/[tripId]', params: { tripId: 't1', bookingId: 'b1', status: 'ACCEPTED', mode: 'AUTOMATIC' } }));
  });
});

describe('fin de réservation', () => {
  beforeEach(() => api.getTrip.mockResolvedValue({ id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: future(60) }));
  it('réservation confirmée', async () => {
    useLocalSearchParams.mockReturnValue({ tripId: 't1', bookingId: 'b1', status: 'ACCEPTED', mode: 'AUTOMATIC' });
    await renderWithClient(<ReservationDone />);
    expect(await screen.findByText('Réservation confirmée')).toBeTruthy();
    expect(await screen.findByText(/Cotonou → Porto-Novo/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Voir ma réservation'));
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/booking/[id]', params: { id: 'b1' } });
  });
  it('demande envoyée au conducteur', async () => {
    useLocalSearchParams.mockReturnValue({ tripId: 't1', bookingId: 'b2', status: 'PENDING', mode: 'MANUAL' });
    await renderWithClient(<ReservationDone />);
    expect(await screen.findByText('Demande envoyée au conducteur')).toBeTruthy();
  });
});
