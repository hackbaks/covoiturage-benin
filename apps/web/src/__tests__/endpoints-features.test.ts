import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as f from '@/lib/endpoints-features';

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const D = new Date('2026-11-20T07:30:00.000Z');
const ISO = '2026-11-20T07%3A30%3A00.000Z';
const A = { lat: 6.37, lng: 2.39 };
const B = { lat: 6.49, lng: 2.62 };

const cases: Array<[string, () => Promise<unknown>, string, string, unknown?]> = [
  ['getCommissionConfig', () => f.getCommissionConfig(), 'GET', '/relais/commissions/config'],
  ['getCancellationPolicy', () => f.getCancellationPolicy(), 'GET', '/relais/cancellation-policy'],
  ['getQuote', () => f.getQuote('t1', 2), 'GET', '/relais/bookings/quote?tripId=t1&seats=2'],
  ['getReceipt', () => f.getReceipt('p1'), 'GET', '/relais/receipts/p1'],
  ['transactionsHistory', () => f.transactionsHistory({ type: 'PAYMENT' as never, from: D, take: 20 }), 'GET', `/relais/transactions/history?type=PAYMENT&from=${ISO}&take=20`],
  ['transactionsHistory vide', () => f.transactionsHistory(), 'GET', '/relais/transactions/history'],
  ['myPayouts', () => f.myPayouts(), 'GET', '/relais/payouts?take=20&skip=0'],
  ['reservationHistory', () => f.reservationHistory({ status: 'CONFIRMED', take: 10 }), 'GET', '/relais/reservations/history?status=CONFIRMED&take=10'],
  ['reservationDetail', () => f.reservationDetail('b1'), 'GET', '/relais/reservations/b1'],
  ['changeSeats', () => f.changeSeats('b1', 2), 'PUT', '/relais/reservations/b1', { seats: 2 }],
  ['cancelReservation', () => f.cancelReservation('b1'), 'POST', '/relais/reservations/b1/cancel'],
  ['createReservation', () => f.createReservation({ tripId: 't1', seats: 1 }), 'POST', '/relais/bookings', { tripId: 't1', seats: 1 }],
  ['listMyTrips', () => f.listMyTrips({ scope: 'upcoming' }), 'GET', '/relais/trips?scope=upcoming'],
  ['tripsHistory', () => f.tripsHistory(), 'GET', '/relais/trips/history'],
  ['publishTrip', () => f.publishTrip('t1'), 'POST', '/relais/trips/t1/publish'],
  ['archiveTrip', () => f.archiveTrip('t1'), 'POST', '/relais/trips/t1/archive'],
  ['deleteTrip', () => f.deleteTrip('t1'), 'DELETE', '/relais/trips/t1'],
  ['updateTrip', () => f.updateTrip('t1', { seats: 2, departureAt: D }), 'PUT', '/relais/trips/t1', { seats: 2, departureAt: D.toISOString() }],
  ['getAvailableSeats', () => f.getAvailableSeats('t1'), 'GET', '/relais/trips/t1/available-seats'],
  [
    'createTripV2',
    () => f.createTripV2({ originLabel: 'A', destinationLabel: 'B', origin: A, destination: B, departureAt: D, seats: 3, vehicleId: 'v1', draft: true }),
    'POST',
    '/relais/trips',
    { originLabel: 'A', destinationLabel: 'B', origin: A, destination: B, departureAt: D.toISOString(), seats: 3, vehicleId: 'v1', draft: true, preexistingDeclared: true },
  ],
  [
    'searchTripsV2',
    () => f.searchTripsV2({ origin: A, destination: B, departAt: D, seats: 2, sort: 'price', verifiedOnly: true, maxFareXof: 2000 }),
    'GET',
    `/relais/trips/search?originLat=6.37&originLng=2.39&destLat=6.49&destLng=2.62&departAt=${ISO}&seats=2&maxFareXof=2000&verifiedOnly=true&sort=price`,
  ],
  ['tripSuggestions', () => f.tripSuggestions('Cot'), 'GET', '/relais/trips/search/suggestions?q=Cot'],
  ['listSavedSearches', () => f.listSavedSearches(), 'GET', '/relais/trips/search/saved'],
  ['saveSearch', () => f.saveSearch({ origin: A, destination: B, departAt: D, alerts: true }), 'POST', '/relais/trips/search/saved', { origin: A, destination: B, departAt: D.toISOString(), alerts: true }],
  ['deleteSavedSearch', () => f.deleteSavedSearch('s1'), 'DELETE', '/relais/trips/search/saved/s1'],
  ['identityUploadUrl', () => f.identityUploadUrl('image/jpeg'), 'POST', '/relais/identity/upload-url', { contentType: 'image/jpeg' }],
  ['submitIdentity', () => f.submitIdentity({ documentType: 'ID_CARD', storageKey: 'k' }), 'POST', '/relais/identity/verify', { documentType: 'ID_CARD', storageKey: 'k' }],
  ['identityStatus', () => f.identityStatus('u1'), 'GET', '/relais/users/u1/identity-status'],
  ['listMyVehicles', () => f.listMyVehicles(), 'GET', '/relais/vehicles'],
  ['getVehicle', () => f.getVehicle('v1'), 'GET', '/relais/vehicles/v1'],
  ['vehicleVerification', () => f.vehicleVerification('v1'), 'GET', '/relais/vehicles/v1/verification'],
  ['updateVehicle', () => f.updateVehicle('v1', { color: 'Noir' }), 'PATCH', '/relais/vehicles/v1', { color: 'Noir' }],
  ['vehiclePhotoUploadUrl', () => f.vehiclePhotoUploadUrl('v1', 'image/png'), 'POST', '/relais/vehicles/v1/photos/upload-url', { contentType: 'image/png' }],
  ['addVehiclePhotos', () => f.addVehiclePhotos('v1', ['k1', 'k2']), 'POST', '/relais/vehicles/v1/photos', { storageKeys: ['k1', 'k2'] }],
  ['removeVehiclePhoto', () => f.removeVehiclePhoto('v1', 'p1'), 'DELETE', '/relais/vehicles/v1/photos/p1'],
  ['rateBooking', () => f.rateBooking('b1', { rating: 5 } as never), 'POST', '/relais/bookings/b1/review', { rating: 5 }],
  ['ratingSummary', () => f.ratingSummary('u1'), 'GET', '/relais/users/u1/rating-summary'],
  ['userRatings', () => f.userRatings('u1'), 'GET', '/relais/users/u1/ratings?take=20&skip=0'],
  ['disputeRating', () => f.disputeRating('r1', 'injuste'), 'POST', '/relais/ratings/r1/dispute', { reason: 'injuste' }],
];

describe('Appels des fonctionnalités (jumeau de features.ts du mobile)', () => {
  it.each(cases)('%s', async (_name, run, method, url, body) => {
    await run();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(url);
    expect(init.method).toBe(method);
    if (body === undefined) expect(init.body).toBeUndefined();
    else expect(JSON.parse(init.body as string)).toEqual(body);
  });

  it('le paiement envoie sa clé d’idempotence', async () => {
    await f.processPayment('cle-1', { bookingId: 'b1', method: 'MTN_MOMO' as never, phone: '+2290197000000' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/relais/payments/process');
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ 'Idempotency-Key': 'cle-1' });
    expect(JSON.parse(init.body as string)).toEqual({ bookingId: 'b1', method: 'MTN_MOMO', phone: '+2290197000000' });
  });

  it('l’export des transactions renvoie le CSV en texte brut', async () => {
    fetchMock.mockImplementation(async () => new Response('date;montant\n2026-11-14;5000', { status: 200, headers: { 'content-type': 'text/csv' } }));
    expect(await f.exportTransactionsCsv({ status: 'PAID' })).toBe('date;montant\n2026-11-14;5000');
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe('/relais/transactions/export?status=PAID&format=csv');
  });
});
