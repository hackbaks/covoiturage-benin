import { screen } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('../src/api', () => require('../test-utils/setup').createApiMock());
jest.mock('../src/auth/store', () => ({ useAuth: (select?: (s: unknown) => unknown) => { const s = { user: { id: 'me', phone: '+2290197000000' } }; return select ? select(s) : s; } }));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import BookingDetail from '../app/booking/[id]';
import CancelBooking from '../app/cancel/[bookingId]';
import Payment from '../app/payment/[bookingId]';
import Replacement from '../app/replacement/[bookingId]';
import { activeFrozenTierIndex, buildFrozenTierRows, frozenTierWindow, hasFrozenPolicy, refundForPercent } from '../src/booking/cancellation';
import { cancelCauseMessage, isSuspensionCause, parseCancelCause } from '../src/booking/cancelCause';
import { mutableGroups, notificationExtraLine, notificationMeta } from '../src/lib/labels';
import { routeForNotification } from '../src/lib/notificationRoute';
import { future, quote, renderWithClient, reservation } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { useLocalSearchParams } = routerModule as unknown as { useLocalSearchParams: jest.Mock };

const frozen = (over: Record<string, unknown> = {}) => ({
  version: 3,
  tiers: [{ minHours: 24, maxHours: null, refundPercent: 100 }, { minHours: 2, maxHours: 24, refundPercent: 80 }, { minHours: 0, maxHours: 2, refundPercent: 0 }],
  hoursBeforeDeparture: 5,
  refundIfCancelledNowXof: 1600,
  ...over,
});
const paid = { payment: { id: 'p', status: 'HELD', totalXof: 2000, refundedXof: 0, paidXof: 2000 } };

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
});

describe('règles figées (logique pure)', () => {
  it('trouve le palier applicable, y compris après le départ', () => {
    expect(activeFrozenTierIndex(frozen() as never)).toBe(1);
    expect(activeFrozenTierIndex(frozen({ hoursBeforeDeparture: 30 }) as never)).toBe(0);
    expect(activeFrozenTierIndex(frozen({ hoursBeforeDeparture: -1 }) as never)).toBe(2);
  });
  it('calcule les remboursements comme le serveur et décrit les fenêtres', () => {
    expect(refundForPercent(2000, 80)).toBe(1600);
    expect(refundForPercent(1001, 50)).toBe(501);
    const rows = buildFrozenTierRows(frozen() as never, { paidXof: 2000, highlight: true });
    expect(rows.map((r) => r.refundXof)).toEqual([2000, 1600, 0]);
    expect(rows.map((r) => r.active)).toEqual([false, true, false]);
    expect(buildFrozenTierRows(frozen() as never, { paidXof: null, highlight: false }).every((r) => !r.active && r.refundXof === null)).toBe(true);
    expect(frozenTierWindow({ minHours: 24, maxHours: null, refundPercent: 100 })).toBe('24 h ou plus avant le départ');
    expect(frozenTierWindow({ minHours: 0, maxHours: 2, refundPercent: 0 })).toBe('Moins de 2 h avant le départ');
    expect(hasFrozenPolicy(undefined)).toBe(false);
    expect(hasFrozenPolicy(frozen() as never)).toBe(true);
  });
});

describe('cause d’annulation (logique pure)', () => {
  it('message neutre selon la cause, sans accuser', () => {
    expect(cancelCauseMessage('DRIVER_SUSPENDED')).toMatch(/compte du conducteur est suspendu/);
    expect(cancelCauseMessage('DOCUMENT_EXPIRED')).toBe(cancelCauseMessage('DRIVER_SUSPENDED'));
    expect(cancelCauseMessage('DOCUMENT_EXPIRED')).not.toMatch(/pièce|document|faute/i);
    expect(cancelCauseMessage('ADMIN')).toMatch(/équipe/);
    expect(cancelCauseMessage(null)).toBe('Le conducteur a annulé ce trajet.');
    expect(parseCancelCause('???')).toBeNull();
    expect(isSuspensionCause('DOCUMENT_EXPIRED')).toBe(true);
    expect(isSuspensionCause('DRIVER')).toBe(false);
  });
});

describe('notifications (logique pure)', () => {
  it('route les nouveaux types', () => {
    expect(routeForNotification({ type: 'TRIP_CANCELLED', bookingId: 'b1' })).toEqual({ pathname: '/booking/[id]', params: { id: 'b1' } });
    expect(routeForNotification({ type: 'DOCUMENT_VERIFIED', vehicleId: 'v1' })).toEqual({ pathname: '/driver/vehicle/[id]', params: { id: 'v1' } });
    expect(routeForNotification({ type: 'DOCUMENT_REJECTED', documentId: 'd1' })).toEqual({ pathname: '/driver/piece/[id]', params: { id: 'd1' } });
    expect(routeForNotification({ type: 'DOCUMENT_REJECTED' })).toEqual({ pathname: '/driver/pieces' });
    expect(routeForNotification({ type: 'VEHICLE_DOCUMENTS_REQUIRED', vehicleId: 'v1' })).toEqual({ pathname: '/driver/vehicle/[id]', params: { id: 'v1' } });
    expect(routeForNotification({ type: 'VEHICLE_DOCUMENTS_REQUIRED' })).toEqual({ pathname: '/driver/vehicles' });
    expect(routeForNotification({ type: 'DRIVER_TRIPS_CANCELLED' })).toEqual({ pathname: '/driver/trips-annules' });
  });
  it('libellé, icône et ligne de cause', () => {
    expect(notificationMeta('DOCUMENT_VERIFIED').label).toBe('Pièce validée');
    expect(notificationMeta('INCONNU').icon).toBe('bell');
    expect(notificationExtraLine('TRIP_CANCELLED', { cause: 'DRIVER_SUSPENDED' })).toMatch(/suspendu/);
    expect(notificationExtraLine('TRIP_CANCELLED', { cause: 'DRIVER' })).toBeNull();
    expect(notificationExtraLine('BOOKING_ACCEPTED', { cause: 'ADMIN' })).toBeNull();
  });
  it('les préférences n’offrent jamais les types toujours envoyés', () => {
    const all = mutableGroups(null).flatMap((g) => g.types);
    for (const t of ['PAYMENT_CONFIRMED', 'REFUND_DONE', 'TRIP_REMINDER', 'TRIP_CANCELLED', 'EMERGENCY_ALERT']) expect(all).not.toContain(t);
    expect(all).toContain('DOCUMENT_VERIFIED');
    const fromApi = mutableGroups(['NEW_MESSAGE', 'NOUVEAU_TYPE']);
    expect(fromApi.map((g) => g.key)).toEqual(['messages', 'other']);
  });
});

describe('C1 — règles figées à l’annulation', () => {
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ bookingId: 'b1' });
    api.getQuote.mockResolvedValue(quote());
  });
  it('affiche les paliers figés, le palier actuel et le montant du serveur', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ ...paid, cancellationPolicy: frozen() }));
    await renderWithClient(<CancelBooking />);
    expect(await screen.findByText('Palier actuel')).toBeTruthy();
    expect(screen.getByText(/Ces règles sont celles du jour de votre réservation/)).toBeTruthy();
    expect(screen.getAllByText(/1.600/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Barème d’annulation en vigueur')).toBeNull();
    expect(api.getCancellationPolicy).not.toHaveBeenCalled();
  });
  it('sans règles figées, repli sur le barème en vigueur étiqueté comme tel', async () => {
    api.getCancellationPolicy.mockResolvedValue(quote().cancellationPolicy);
    api.reservationDetail.mockResolvedValue(reservation(paid));
    await renderWithClient(<CancelBooking />);
    expect(await screen.findByText('Barème d’annulation en vigueur')).toBeTruthy();
  });
  it('état d’erreur avec « Réessayer »', async () => {
    api.reservationDetail.mockRejectedValue(new Error('réseau'));
    await renderWithClient(<CancelBooking />);
    expect(await screen.findByText('Réessayer')).toBeTruthy();
  });
});

describe('C2 — annulation par suspension', () => {
  const cancelled = (over: Record<string, unknown> = {}) =>
    reservation({ status: 'CANCELLED', cancelledBy: 'DRIVER', cancelCause: 'DRIVER_SUSPENDED', trip: { ...reservation().trip, status: 'CANCELLED' }, ...paid, ...over });
  it('fiche réservation : message neutre et remboursement', async () => {
    useLocalSearchParams.mockReturnValue({ id: 'b1' });
    api.getTrip.mockResolvedValue({ id: 't1', status: 'CANCELLED', currencyCode: 'XOF' });
    api.reservationDetail.mockResolvedValue(cancelled());
    await renderWithClient(<BookingDetail />);
    expect(await screen.findByText(/compte du conducteur est suspendu/)).toBeTruthy();
    expect(screen.getByText(/Remboursement possible/)).toBeTruthy();
  });
  it('écran de remplacement : même message', async () => {
    useLocalSearchParams.mockReturnValue({ bookingId: 'b1' });
    api.searchAlternativesB.mockResolvedValue([]);
    api.getTrip.mockResolvedValue({ id: 't1', currencyCode: 'XOF' });
    api.reservationDetail.mockResolvedValue(cancelled());
    await renderWithClient(<Replacement />);
    expect(await screen.findByText(/compte du conducteur est suspendu/)).toBeTruthy();
    expect(screen.getByText(/Aucune alternative trouvée/)).toBeTruthy();
  });
});

describe('C6/C7/C9 — devise et règles appliquées', () => {
  it('le paiement affiche la devise du devis et la version de commission', async () => {
    useLocalSearchParams.mockReturnValue({ bookingId: 'b1' });
    api.reservationDetail.mockResolvedValue(reservation({ status: 'AWAITING_PAYMENT', expiresAt: future(10), commissionVersion: 4 }));
    api.getQuote.mockResolvedValue(quote({ currencyCode: 'GHS', passengerPaysXof: 2000 }));
    await renderWithClient(<Payment />);
    expect(await screen.findByText('Règles appliquées : commission v4')).toBeTruthy();
    expect((await screen.findAllByText(/2 000 GHS/)).length).toBeGreaterThan(0);
  });
});
