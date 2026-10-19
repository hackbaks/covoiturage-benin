import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import React from 'react';

/** Noms des fonctions de `src/api` utilisées par les écrans : chacune devient un `jest.fn()` dans les tests. */
const API_FUNCTIONS = [
  'getQuote', 'getTrip', 'getReputation', 'createReservation', 'getAvailableSeats', 'reservationDetail', 'reservationHistory', 'cancelReservation', 'changeSeats',
  'getCancellationPolicy', 'processPayment', 'getPayment', 'getReceipt', 'transactionsHistory', 'exportTransactionsCsv', 'myPayouts', 'getCommissionConfig', 'searchTripsV2',
  'saveSearch', 'listSavedSearches', 'deleteSavedSearch', 'createAlert', 'autocomplete', 'geocode', 'tripSuggestions', 'listMyTrips', 'tripsHistory', 'publishTrip',
  'archiveTrip', 'deleteTrip', 'updateTrip', 'createTripV2', 'createRecurring', 'getDriver', 'listMyVehicles', 'getVehicle', 'vehicleVerification', 'updateVehicle',
  'vehiclePhotoUploadUrl', 'addVehiclePhotos', 'removeVehiclePhoto', 'identityStatus', 'identityUploadUrl', 'submitIdentity', 'ratingSummary', 'userRatings',
  'disputeRating', 'rateBooking', 'listNotifications', 'markNotificationRead', 'markNotificationUnread', 'archiveNotification', 'getNotificationPreferences',
  'saveNotificationPreferences', 'createIncident', 'listIncidents', 'getIncident', 'sendIncidentMessage', 'incidentUploadUrl', 'searchAlternatives',
  'transferReservation', 'requestReplacementRefund', 'tripBookings', 'cancelTrip', 'uploadToPresigned', 'getLegalTexts', 'getMe', 'acceptLegal', 'applyAsDriver',
  'documentUploadUrl', 'registerDocument', 'createVehicle', 'shareTrip', 'markNoShow', 'acceptBooking', 'rejectBooking', 'startTrip', 'completeTrip', 'getReputation',
];

export function createApiMock(): Record<string, jest.Mock> {
  const mock: Record<string, jest.Mock> = {
    apiErrorMessage: jest.fn((e: unknown) => (e as Error).message),
    httpStatus: jest.fn(() => null),
    isRetryable: jest.fn(() => false),
  };
  for (const name of API_FUNCTIONS) mock[name] = jest.fn();
  return mock;
}

export function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

export const future = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

export const reservation = (over: Record<string, unknown> = {}) => ({
  id: '22222222-2222-4222-8222-222222222222', tripId: '11111111-1111-4111-8111-111111111111', seats: 2, status: 'ACCEPTED', pickupLabel: null, dropoffLabel: null, expiresAt: null, completedAt: null, createdAt: '2026-01-01T00:00:00Z', phase: 'UPCOMING',
  trip: { id: '11111111-1111-4111-8111-111111111111', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: future(60), status: 'SCHEDULED', fareXof: 1000 },
  driver: { id: 'd1', firstName: 'Awa' }, vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Gris' }, reviewGiven: null, reviewReceived: null, ...over,
});

export const quote = (over: Record<string, unknown> = {}) => ({
  tripId: '11111111-1111-4111-8111-111111111111', priceXof: 1000, seats: 2, subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000, driverNetXof: 1800,
  commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentRequired: true,
  cancellationPolicy: { tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] }, ...over,
});
