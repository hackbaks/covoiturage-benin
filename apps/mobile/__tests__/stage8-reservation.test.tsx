import { fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('../src/api', () => require('../test-utils/setup').createApiMock());
jest.mock('../src/api/stage8-passenger-a', () => ({ listCountries: jest.fn() }));
jest.mock('../src/auth/store', () => ({ useAuth: (select?: (s: unknown) => unknown) => { const s = { user: { id: 'me', phone: '+2290197000000' } }; return select ? select(s) : s; } }));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import * as stage8 from '../src/api/stage8-passenger-a';
import BookingDetail from '../app/booking/[id]';
import CancelBooking from '../app/cancel/[bookingId]';
import Country from '../app/country';
import Replacement from '../app/replacement/[bookingId]';
import { activeTierIndex, buildTierRows } from '../src/booking/cancellation';
import { countryLine } from '../src/booking/countries';
import { cancelledByDriver, refundableXof, requestSteps } from '../src/booking/request';
import { future, quote, renderWithClient, reservation } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { useLocalSearchParams } = routerModule as unknown as { useLocalSearchParams: jest.Mock };
const countries = stage8 as unknown as { listCountries: jest.Mock };
const NBSP = ' ';
const policy = quote().cancellationPolicy;

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  countries.listCountries.mockReset();
});

describe('barème d’annulation (logique pure)', () => {
  it('repère le palier applicable', () => {
    expect(activeTierIndex(policy, 48)).toBe(0);
    expect(activeTierIndex(policy, 5)).toBe(1);
    expect(activeTierIndex(policy, 1)).toBe(2);
    expect(activeTierIndex({ tiers: [] }, 1)).toBe(-1);
  });
  it('calcule le remboursement et la période de chaque palier', () => {
    const rows = buildTierRows(policy, { departureAt: future(60), hoursBefore: 1, paidXof: 2000 });
    expect(rows.map((r) => r.refundXof)).toEqual([2000, 1800, 1000]);
    expect(rows.map((r) => r.active)).toEqual([false, false, true]);
    expect(rows[0]!.window).toMatch(/^Jusqu’au /);
    expect(rows[1]!.window).toMatch(/^Du .* au /);
    expect(buildTierRows(policy, { departureAt: future(60), hoursBefore: 1, paidXof: null })[0]!.refundXof).toBeNull();
  });
});

describe('demande et annulation par le conducteur (logique pure)', () => {
  it('décrit trois étapes à partir des faits connus', () => {
    const steps = requestSteps(reservation({ status: 'PENDING', expiresAt: future(30) }) as never, 30 * 60_000);
    expect(steps.map((s) => s.state)).toEqual(['done', 'current', 'todo']);
    expect(steps[1]!.detail).toContain('il reste');
  });
  it('reconnaît un trajet annulé par le conducteur et le montant remboursable', () => {
    const b = reservation({ status: 'CANCELLED', cancelledBy: 'DRIVER', trip: { ...reservation().trip, status: 'CANCELLED' } }) as never;
    expect(cancelledByDriver(b)).toBe(true);
    expect(cancelledByDriver(reservation({ status: 'CANCELLED', cancelledBy: 'PASSENGER', trip: { ...reservation().trip, status: 'CANCELLED' } }) as never)).toBe(false);
    expect(refundableXof({ payment: { id: 'p', status: 'HELD', totalXof: 2000, refundedXof: 0, paidXof: 2000 } })).toBe(2000);
    expect(refundableXof({ payment: null })).toBeNull();
  });
  it('formate un pays', () => expect(countryLine({ name: 'Bénin', currencyCode: 'XOF' })).toBe('Bénin · XOF'));
});

describe('C1 — règles d’annulation', () => {
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ bookingId: 'b1' });
    api.getCancellationPolicy.mockResolvedValue(policy);
    api.getQuote.mockResolvedValue(quote());
  });
  it('met le palier actuel en évidence avec le montant remboursé', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ payment: { id: 'p', status: 'HELD', totalXof: 2000, refundedXof: 0, paidXof: 2000 } }));
    await renderWithClient(<CancelBooking />);
    expect(await screen.findByText('Palier actuel')).toBeTruthy();
    expect(screen.getByText('Barème d’annulation en vigueur')).toBeTruthy();
    expect((await screen.findAllByText(new RegExp(`remboursé : 1.800${NBSP}FCFA`))).length).toBe(1);
  });
});

describe('C2 — trajet annulé', () => {
  const cancelled = (over: Record<string, unknown> = {}) =>
    reservation({ status: 'CANCELLED', cancelledBy: 'DRIVER', trip: { ...reservation().trip, status: 'CANCELLED' }, payment: { id: 'p', status: 'HELD', totalXof: 2000, refundedXof: 0, paidXof: 2000 }, ...over });
  it('explique sans inventer de motif et annonce le remboursement', async () => {
    useLocalSearchParams.mockReturnValue({ id: 'b1' });
    api.getTrip.mockResolvedValue({ id: 't1', status: 'CANCELLED' });
    api.reservationDetail.mockResolvedValue(cancelled());
    await renderWithClient(<BookingDetail />);
    expect(await screen.findByText('Que faire maintenant ?')).toBeTruthy();
    expect(screen.getByText(/Remboursement possible/)).toBeTruthy();
    expect(screen.queryByText(/suspen/i)).toBeNull();
  });
  it('l’écran de remplacement affiche le montant du remboursement', async () => {
    useLocalSearchParams.mockReturnValue({ bookingId: 'b1' });
    api.searchAlternatives.mockResolvedValue([]);
    api.reservationDetail.mockResolvedValue(cancelled());
    await renderWithClient(<Replacement />);
    expect(await screen.findByText(new RegExp(`Remboursement intégral : 2.000${NBSP}FCFA`))).toBeTruthy();
  });
});

describe('C3 — demande en attente', () => {
  it('montre les étapes, le mode figé et « Annuler ma demande »', async () => {
    useLocalSearchParams.mockReturnValue({ id: 'b1' });
    api.getTrip.mockResolvedValue({ id: 't1', status: 'SCHEDULED' });
    api.reservationDetail.mockResolvedValue(reservation({ status: 'PENDING', bookingModeSnapshot: 'MANUAL', expiresAt: future(120) }));
    await renderWithClient(<BookingDetail />);
    expect(await screen.findByText('Réponse du conducteur')).toBeTruthy();
    expect(screen.getByText(/Sur demande/)).toBeTruthy();
    expect(screen.getByText('Étape 2 sur 3')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Annuler ma demande'));
    expect((routerModule as unknown as { router: { push: jest.Mock } }).router.push).toHaveBeenCalledWith({ pathname: '/cancel/[bookingId]', params: { bookingId: 'b1' } });
  });
});

describe('C4 — choix du pays', () => {
  it('liste les pays ouverts, sélectionne, et garde « Continuer » désactivé sans route d’enregistrement', async () => {
    countries.listCountries.mockResolvedValue([{ id: 'c1', isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo' }]);
    await renderWithClient(<Country />);
    await fireEvent.press(await screen.findByLabelText('Bénin · XOF'));
    expect(screen.getByLabelText('Bénin · XOF, sélectionné')).toBeTruthy();
    expect(screen.getByLabelText('Continuer').props.accessibilityState?.disabled).toBe(true);
    expect(screen.getByText(/pas encore disponible/)).toBeTruthy();
  });
  it('état vide', async () => {
    countries.listCountries.mockResolvedValue([]);
    await renderWithClient(<Country />);
    expect(await screen.findByText('Aucun pays ouvert')).toBeTruthy();
  });
});
