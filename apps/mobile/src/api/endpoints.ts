import type { AxiosInstance } from 'axios';
import { uuidSegment } from '../lib/ids';
import { apiClient } from './instance';
import type {
  Booking, DocumentType, DriverProfile, EmergencyResponse, LatLng, LegalDocument, LegalStatus, LegalText, Me, Message, PlaceSuggestion, PresignedUpload, QuickMessage,
  RecurringTrip, Reputation, SearchResponse, ShareLink, Tokens, Trip, TripBooking, TripStatus, Vehicle,
} from './types';

/**
 * Une fonction par route de l'API : les écrans n'écrivent jamais d'URL. Les corps de requête sont typés
 * (l'API refuse tout champ inconnu : une faute de frappe ici serait une erreur 400 en production).
 */
const h = (): AxiosInstance => apiClient().http;
const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

// ---- Authentification
export const requestOtp = (phone: string) => data<{ sent: true }>(h().post('/auth/otp/request', { phone }));
export const verifyOtp = (phone: string, code: string, deviceInfo?: string) => data<Tokens>(h().post('/auth/otp/verify', { phone, code, deviceInfo }));
export const logoutRequest = (refreshToken: string) => h().post('/auth/logout', { refreshToken });

// ---- Profil
export const getMe = () => data<Me>(h().get('/me'));
export const updateMe = (body: { firstName?: string; lastName?: string; district?: string }) => data<Me>(h().patch('/me', body));
export const recordConsent = () => data<{ consentAt: string }>(h().post('/me/consent'));

// ---- Textes juridiques
export const getLegalTexts = () => data<LegalText[]>(h().get('/legal'));
export const acceptLegal = (document: LegalDocument, version: string) => data<LegalStatus>(h().post('/me/legal/accept', { document, version }));
export const registerDeviceToken = (token: string, platform: 'android' | 'ios') => h().post('/me/device-tokens', { token, platform });
export const deleteAccount = () => h().delete('/me');
export const photoUploadUrl = (contentType: 'image/jpeg' | 'image/png') => data<PresignedUpload>(h().post('/me/photo/upload-url', { contentType }));
export const setPhoto = (storageKey: string) => data<Me>(h().put('/me/photo', { storageKey }));
export const getReputation = (userId: string) => data<Reputation>(h().get(`/users/${uuidSegment(userId)}/reputation`));

// ---- Cartes
export const autocomplete = (q: string) => data<PlaceSuggestion[]>(h().get('/maps/autocomplete', { params: { q } }));
export const geocode = (address: string) => data<PlaceSuggestion | null>(h().get('/maps/geocode', { params: { address } }));
export const meetingPoints = (at: LatLng, radiusM = 3000) =>
  data<{ id: string; name: string; zone: string; lat: number; lng: number; distanceM: number }[]>(h().get('/meeting-points', { params: { lat: at.lat, lng: at.lng, radiusM } }));

// ---- Recherche
export interface SearchParams {
  origin: LatLng;
  destination: LatLng;
  departAt: Date;
  seats: number;
  windowMin?: number;
  maxWalkM?: number;
}
export const searchTrips = (p: SearchParams) =>
  data<SearchResponse>(
    h().get('/search/trips', {
      params: { originLat: p.origin.lat, originLng: p.origin.lng, destLat: p.destination.lat, destLng: p.destination.lng, departAt: p.departAt.toISOString(), seats: p.seats, windowMin: p.windowMin, maxWalkM: p.maxWalkM },
    }),
  );
export const createAlert = (p: { origin: LatLng; destination: LatLng; departAt: Date; seats: number }) =>
  data(h().post('/search/alerts', { origin: p.origin, destination: p.destination, departAt: p.departAt.toISOString(), seats: p.seats }));

// ---- Trajets (passager et conducteur)
export const getTrip = (id: string) => data<Trip>(h().get(`/trips/${uuidSegment(id)}`));

// ---- Réservations
export const createBooking = (b: { tripId: string; seats: number; pickupLabel?: string; dropoffLabel?: string }) => data<Booking>(h().post('/bookings', b));
export const myBookings = () => data<Booking[]>(h().get('/bookings/mine'));
export const cancelBooking = (id: string) => data<{ cancelled: true }>(h().post(`/bookings/${uuidSegment(id)}/cancel`));

// ---- Messagerie
export const quickMessages = () => data<QuickMessage[]>(h().get('/messages/predefined'));
export const listMessages = (bookingId: string, before?: string) => data<Message[]>(h().get(`/bookings/${uuidSegment(bookingId)}/messages`, { params: { before, limit: 50 } }));
export const sendMessage = (bookingId: string, m: { body?: string; predefinedKey?: string }) => data<Message>(h().post(`/bookings/${uuidSegment(bookingId)}/messages`, m));
export const reportMessage = (messageId: string, reason: string) => h().post(`/messages/${uuidSegment(messageId)}/report`, { reason });

// ---- Évaluations
export interface ReviewInput { rating: number; punctuality?: number; respect?: number; communication?: number; driving?: number; comment?: string }
export const createReview = (bookingId: string, r: ReviewInput) => data(h().post(`/bookings/${uuidSegment(bookingId)}/review`, r));

// ---- Sécurité
export const createReport = (r: { reason: string; targetId?: string; tripId?: string; bookingId?: string; details?: string }) => data<{ id: string }>(h().post('/reports', r));
export const blockUser = (userId: string) => data<{ blocked: true; cancelledBookings: number }>(h().post('/blocks', { userId }));
export const listBlocks = () => data<{ blockedId: string; createdAt: string; blocked: { firstName: string | null } }[]>(h().get('/blocks'));
export const unblockUser = (userId: string) => h().delete(`/blocks/${uuidSegment(userId)}`);
export const triggerEmergency = (e: { lat?: number; lng?: number; tripId?: string; note?: string }) => data<EmergencyResponse>(h().post('/emergency', e));
export const shareTrip = (tripId: string, label?: string) => data<ShareLink>(h().post(`/trips/${uuidSegment(tripId)}/share`, { label }));

// ---- Mode conducteur
export const applyAsDriver = () => data(h().post('/drivers/apply'));
export const getDriver = () => data<DriverProfile>(h().get('/drivers/me'));
export const documentUploadUrl = (contentType: 'image/jpeg' | 'image/png' | 'application/pdf') => data<PresignedUpload>(h().post('/drivers/documents/upload-url', { contentType }));
export const registerDocument = (d: { type: DocumentType; storageKey: string; expiresAt?: string; vehicleId?: string }) => data(h().post('/drivers/documents', d));
export const listVehicles = () => data<Vehicle[]>(h().get('/vehicles'));
export const createVehicle = (v: Omit<Vehicle, 'id'>) => data<Vehicle>(h().post('/vehicles', v));
export const deleteVehicle = (id: string) => h().delete(`/vehicles/${uuidSegment(id)}`);

export interface NewTrip {
  originLabel: string;
  destinationLabel: string;
  origin: LatLng;
  destination: LatLng;
  departureAt: Date;
  seats: number;
  vehicleId: string;
  maxDetourMin?: number;
  fareXof?: number;
  notes?: string;
}
export const createTrip = (t: NewTrip) => data<Trip>(h().post('/trips', { ...t, departureAt: t.departureAt.toISOString(), preexistingDeclared: true }));
export const myTrips = (status?: TripStatus) => data<Trip[]>(h().get('/trips/mine', { params: { status } }));
export const cancelTrip = (id: string) => data<{ cancelled: true; notified: number }>(h().post(`/trips/${uuidSegment(id)}/cancel`));
export const startTrip = (id: string) => data(h().post(`/trips/${uuidSegment(id)}/start`));
export const completeTrip = (id: string) => data(h().post(`/trips/${uuidSegment(id)}/complete`));
export const sendPosition = (id: string, p: LatLng) => h().post(`/trips/${uuidSegment(id)}/position`, p);
export const tripBookings = (tripId: string) => data<TripBooking[]>(h().get(`/trips/${uuidSegment(tripId)}/bookings`));
export const acceptBooking = (id: string) => data<Booking>(h().post(`/bookings/${uuidSegment(id)}/accept`));
export const rejectBooking = (id: string, reason?: string) => data<Booking>(h().post(`/bookings/${uuidSegment(id)}/reject`, { reason }));
export const markNoShow = (id: string) => data(h().post(`/bookings/${uuidSegment(id)}/no-show`));

export interface NewRecurring extends Omit<NewTrip, 'departureAt'> {
  weekdays: number[];
  departureTime: string;
}
export const createRecurring = (t: NewRecurring) => data<{ id: string; generated: number }>(h().post('/trips/recurring', { ...t, preexistingDeclared: true }));
export const myRecurring = () => data<RecurringTrip[]>(h().get('/trips/recurring/mine'));
export const stopRecurring = (id: string) => data<{ deactivated: true; cancelledOccurrences: number; keptWithBookings: number }>(h().delete(`/trips/recurring/${uuidSegment(id)}`));

/**
 * Envoi direct d'un fichier vers le stockage privé avec l'autorisation signée de l'API. Le champ `file` doit
 * être le DERNIER du formulaire (exigence du stockage). Type et taille (5 Mo) sont imposés par le stockage lui-même.
 */
export async function uploadToPresigned(upload: PresignedUpload, file: { uri: string; mimeType: string; name: string }): Promise<void> {
  const form = new FormData();
  for (const [k, v] of Object.entries(upload.fields)) form.append(k, v);
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
  const res = await fetch(upload.url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(res.status === 403 ? 'Fichier refusé (type ou taille non acceptés).' : "L'envoi du fichier a échoué.");
}
