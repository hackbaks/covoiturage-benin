import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as e from '@/lib/endpoints';
import type { PresignedUpload } from '@/lib/api-types';

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

/** [libellé, appel, méthode, adresse du relais, corps JSON attendu (ou undefined)] */
const D = new Date('2026-11-20T07:30:00.000Z');
const A = { lat: 6.37, lng: 2.39 };
const B = { lat: 6.49, lng: 2.62 };
const cases: Array<[string, () => Promise<unknown>, string, string, unknown?]> = [
  ['getMe', () => e.getMe(), 'GET', '/relais/me'],
  ['updateMe', () => e.updateMe({ firstName: 'Awa' }), 'PATCH', '/relais/me', { firstName: 'Awa' }],
  ['recordConsent', () => e.recordConsent(), 'POST', '/relais/me/consent'],
  ['getLegalTexts', () => e.getLegalTexts(), 'GET', '/relais/legal'],
  ['acceptLegal', () => e.acceptLegal('TERMS', 'v2'), 'POST', '/relais/me/legal/accept', { document: 'TERMS', version: 'v2' }],
  ['deleteAccount', () => e.deleteAccount(), 'DELETE', '/relais/me'],
  ['photoUploadUrl', () => e.photoUploadUrl('image/png'), 'POST', '/relais/me/photo/upload-url', { contentType: 'image/png' }],
  ['setPhoto', () => e.setPhoto('k1'), 'PUT', '/relais/me/photo', { storageKey: 'k1' }],
  ['getReputation', () => e.getReputation('u1'), 'GET', '/relais/users/u1/reputation'],
  ['autocomplete', () => e.autocomplete('Cot'), 'GET', '/relais/maps/autocomplete?q=Cot'],
  ['geocode', () => e.geocode('Porto-Novo'), 'GET', '/relais/maps/geocode?address=Porto-Novo'],
  ['meetingPoints', () => e.meetingPoints(A), 'GET', '/relais/meeting-points?lat=6.37&lng=2.39&radiusM=3000'],
  [
    'searchTrips',
    () => e.searchTrips({ origin: A, destination: B, departAt: D, seats: 2 }),
    'GET',
    '/relais/search/trips?originLat=6.37&originLng=2.39&destLat=6.49&destLng=2.62&departAt=2026-11-20T07%3A30%3A00.000Z&seats=2',
  ],
  ['createAlert', () => e.createAlert({ origin: A, destination: B, departAt: D, seats: 1 }), 'POST', '/relais/search/alerts', { origin: A, destination: B, departAt: D.toISOString(), seats: 1 }],
  ['getTrip', () => e.getTrip('t1'), 'GET', '/relais/trips/t1'],
  ['createBooking', () => e.createBooking({ tripId: 't1', seats: 1 }), 'POST', '/relais/bookings', { tripId: 't1', seats: 1 }],
  ['myBookings', () => e.myBookings(), 'GET', '/relais/bookings/mine'],
  ['cancelBooking', () => e.cancelBooking('b1'), 'POST', '/relais/bookings/b1/cancel'],
  ['quickMessages', () => e.quickMessages(), 'GET', '/relais/messages/predefined'],
  ['listMessages', () => e.listMessages('b1', 'm9'), 'GET', '/relais/bookings/b1/messages?before=m9&limit=50'],
  ['listMessages sans curseur', () => e.listMessages('b1'), 'GET', '/relais/bookings/b1/messages?limit=50'],
  ['sendMessage', () => e.sendMessage('b1', { body: 'Bonjour' }), 'POST', '/relais/bookings/b1/messages', { body: 'Bonjour' }],
  ['reportMessage', () => e.reportMessage('m1', 'abus'), 'POST', '/relais/messages/m1/report', { reason: 'abus' }],
  ['createReview', () => e.createReview('b1', { rating: 5 }), 'POST', '/relais/bookings/b1/review', { rating: 5 }],
  ['createReport', () => e.createReport({ reason: 'x', targetId: 'u1' }), 'POST', '/relais/reports', { reason: 'x', targetId: 'u1' }],
  ['blockUser', () => e.blockUser('u1'), 'POST', '/relais/blocks', { userId: 'u1' }],
  ['listBlocks', () => e.listBlocks(), 'GET', '/relais/blocks'],
  ['unblockUser', () => e.unblockUser('u1'), 'DELETE', '/relais/blocks/u1'],
  ['triggerEmergency', () => e.triggerEmergency({ lat: 6.4, lng: 2.4, tripId: 't1' }), 'POST', '/relais/emergency', { lat: 6.4, lng: 2.4, tripId: 't1' }],
  ['shareTrip', () => e.shareTrip('t1', 'Maman'), 'POST', '/relais/trips/t1/share', { label: 'Maman' }],
  ['applyAsDriver', () => e.applyAsDriver(), 'POST', '/relais/drivers/apply'],
  ['getDriver', () => e.getDriver(), 'GET', '/relais/drivers/me'],
  ['documentUploadUrl', () => e.documentUploadUrl('application/pdf'), 'POST', '/relais/drivers/documents/upload-url', { contentType: 'application/pdf' }],
  ['registerDocument', () => e.registerDocument({ type: 'DRIVING_LICENSE', storageKey: 'k' }), 'POST', '/relais/drivers/documents', { type: 'DRIVING_LICENSE', storageKey: 'k' }],
  ['listVehicles', () => e.listVehicles(), 'GET', '/relais/vehicles'],
  ['deleteVehicle', () => e.deleteVehicle('v1'), 'DELETE', '/relais/vehicles/v1'],
  [
    'createTrip',
    () => e.createTrip({ originLabel: 'A', destinationLabel: 'B', origin: A, destination: B, departureAt: D, seats: 3, vehicleId: 'v1' }),
    'POST',
    '/relais/trips',
    { originLabel: 'A', destinationLabel: 'B', origin: A, destination: B, departureAt: D.toISOString(), seats: 3, vehicleId: 'v1', preexistingDeclared: true },
  ],
  ['myTrips', () => e.myTrips('PUBLISHED' as never), 'GET', '/relais/trips/mine?status=PUBLISHED'],
  ['cancelTrip', () => e.cancelTrip('t1'), 'POST', '/relais/trips/t1/cancel'],
  ['startTrip', () => e.startTrip('t1'), 'POST', '/relais/trips/t1/start'],
  ['completeTrip', () => e.completeTrip('t1'), 'POST', '/relais/trips/t1/complete'],
  ['sendPosition', () => e.sendPosition('t1', A), 'POST', '/relais/trips/t1/position', A],
  ['tripBookings', () => e.tripBookings('t1'), 'GET', '/relais/trips/t1/bookings'],
  ['acceptBooking', () => e.acceptBooking('b1'), 'POST', '/relais/bookings/b1/accept'],
  ['rejectBooking', () => e.rejectBooking('b1', 'complet'), 'POST', '/relais/bookings/b1/reject', { reason: 'complet' }],
  ['markNoShow', () => e.markNoShow('b1'), 'POST', '/relais/bookings/b1/no-show'],
  [
    'createRecurring',
    () => e.createRecurring({ originLabel: 'A', destinationLabel: 'B', origin: A, destination: B, seats: 3, vehicleId: 'v1', weekdays: [1, 2], departureTime: '07:30' }),
    'POST',
    '/relais/trips/recurring',
    { originLabel: 'A', destinationLabel: 'B', origin: A, destination: B, seats: 3, vehicleId: 'v1', weekdays: [1, 2], departureTime: '07:30', preexistingDeclared: true },
  ],
  ['myRecurring', () => e.myRecurring(), 'GET', '/relais/trips/recurring/mine'],
  ['stopRecurring', () => e.stopRecurring('r1'), 'DELETE', '/relais/trips/recurring/r1'],
];

describe('Appels de l’API (jumeau de endpoints.ts du mobile)', () => {
  it.each(cases)('%s', async (_name, run, method, url, body) => {
    await run();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(url);
    expect(init.method).toBe(method);
    if (body === undefined) expect(init.body).toBeUndefined();
    else expect(JSON.parse(init.body as string)).toEqual(body);
  });
});

describe('Envoi d’un fichier vers le stockage signé', () => {
  const upload: PresignedUpload = { key: 'k', url: 'https://stockage.exemple/bucket', fields: { key: 'k', policy: 'p' }, expiresInSeconds: 300 };
  const file = new File(['x'], 'cni.png', { type: 'image/png' });

  it('place le fichier en dernier dans le formulaire, sans passer par le relais', async () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    await e.uploadToPresigned(upload, file, f);
    expect(f.mock.calls[0][0]).toBe('https://stockage.exemple/bucket');
    const form = (f.mock.calls[0][1] as RequestInit).body as FormData;
    expect([...form.keys()]).toEqual(['key', 'policy', 'file']);
  });

  it('explique un refus du stockage et un échec réseau', async () => {
    await expect(e.uploadToPresigned(upload, file, vi.fn().mockResolvedValue(new Response(null, { status: 403 })))).rejects.toThrow('Fichier refusé (type ou taille non acceptés).');
    await expect(e.uploadToPresigned(upload, file, vi.fn().mockResolvedValue(new Response(null, { status: 500 })))).rejects.toThrow("L'envoi du fichier a échoué.");
  });
});
