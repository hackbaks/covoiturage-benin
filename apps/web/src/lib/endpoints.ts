import { api } from './client';
import type {
  Booking, DocumentType, DriverProfile, EmergencyResponse, LatLng, LegalDocument, LegalStatus, LegalText, Me, Message, PlaceSuggestion, PresignedUpload, QuickMessage,
  RecurringTrip, Reputation, SearchResponse, ShareLink, Trip, TripBooking, TripStatus, Vehicle,
} from './api-types';

/**
 * Une fonction par route de l'API : les écrans n'écrivent jamais d'URL. Jumeau de apps/mobile/src/api/endpoints.ts.
 * Les corps de requête sont typés (l'API refuse tout champ inconnu : une faute de frappe ici serait une erreur 400 en production).
 * La connexion et la déconnexion ne sont pas ici : elles passent par les routes du site (`/connexion/…`, `/deconnexion`).
 */
const get = <T>(path: string, query?: Record<string, string | number | boolean | undefined | null>) => api<T>(path, { query });
const post = <T = unknown>(path: string, body?: unknown, extra: { idempotencyKey?: string } = {}) => api<T>(path, { method: 'POST', body, ...extra });
const put = <T = unknown>(path: string, body?: unknown) => api<T>(path, { method: 'PUT', body });
const patch = <T = unknown>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body });
const del = <T = unknown>(path: string) => api<T>(path, { method: 'DELETE' });

// ---- Profil
export const getMe = () => get<Me>('/me');
export const updateMe = (body: { firstName?: string; lastName?: string; district?: string }) => patch<Me>('/me', body);
export const recordConsent = () => post<{ consentAt: string }>('/me/consent');

// ---- Textes juridiques
export const getLegalTexts = () => get<LegalText[]>('/legal');
export const acceptLegal = (document: LegalDocument, version: string) => post<LegalStatus>('/me/legal/accept', { document, version });
export const deleteAccount = () => del('/me');
/** Droit d'accès : toutes les données de la personne (JSON), limité à 3 exports par heure. */
export const exportMyData = () => get<Record<string, unknown>>('/me/export');
export const photoUploadUrl = (contentType: 'image/jpeg' | 'image/png') => post<PresignedUpload>('/me/photo/upload-url', { contentType });
export const setPhoto = (storageKey: string) => put<Me>('/me/photo', { storageKey });
export const getReputation = (userId: string) => get<Reputation>(`/users/${userId}/reputation`);

// ---- Cartes
export const autocomplete = (q: string) => get<PlaceSuggestion[]>('/maps/autocomplete', { q });
export const geocode = (address: string) => get<PlaceSuggestion | null>('/maps/geocode', { address });
export const meetingPoints = (at: LatLng, radiusM = 3000) =>
  get<{ id: string; name: string; zone: string; lat: number; lng: number; distanceM: number }[]>('/meeting-points', { lat: at.lat, lng: at.lng, radiusM });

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
  get<SearchResponse>('/search/trips', {
    originLat: p.origin.lat, originLng: p.origin.lng, destLat: p.destination.lat, destLng: p.destination.lng, departAt: p.departAt.toISOString(), seats: p.seats, windowMin: p.windowMin, maxWalkM: p.maxWalkM,
  });
export const createAlert = (p: { origin: LatLng; destination: LatLng; departAt: Date; seats: number }) =>
  post('/search/alerts', { origin: p.origin, destination: p.destination, departAt: p.departAt.toISOString(), seats: p.seats });

// ---- Trajets (passager et conducteur)
export const getTrip = (id: string) => get<Trip>(`/trips/${id}`);

// ---- Réservations
export const createBooking = (b: { tripId: string; seats: number; pickupLabel?: string; dropoffLabel?: string }) => post<Booking>('/bookings', b);
export const myBookings = () => get<Booking[]>('/bookings/mine');
export const cancelBooking = (id: string) => post<{ cancelled: true }>(`/bookings/${id}/cancel`);

// ---- Messagerie
export const quickMessages = () => get<QuickMessage[]>('/messages/predefined');
export const listMessages = (bookingId: string, before?: string) => get<Message[]>(`/bookings/${bookingId}/messages`, { before, limit: 50 });
export const sendMessage = (bookingId: string, m: { body?: string; predefinedKey?: string }) => post<Message>(`/bookings/${bookingId}/messages`, m);
export const reportMessage = (messageId: string, reason: string) => post(`/messages/${messageId}/report`, { reason });

// ---- Évaluations
export interface ReviewInput { rating: number; punctuality?: number; respect?: number; communication?: number; driving?: number; comment?: string }
export const createReview = (bookingId: string, r: ReviewInput) => post(`/bookings/${bookingId}/review`, r);

// ---- Sécurité
export const createReport = (r: { reason: string; targetId?: string; tripId?: string; bookingId?: string; details?: string }) => post<{ id: string }>('/reports', r);
export const blockUser = (userId: string) => post<{ blocked: true; cancelledBookings: number }>('/blocks', { userId });
export const listBlocks = () => get<{ blockedId: string; createdAt: string; blocked: { firstName: string | null } }[]>('/blocks');
export const unblockUser = (userId: string) => del(`/blocks/${userId}`);
export const triggerEmergency = (e: { lat?: number; lng?: number; tripId?: string; note?: string }) => post<EmergencyResponse>('/emergency', e);
export const shareTrip = (tripId: string, label?: string) => post<ShareLink>(`/trips/${tripId}/share`, { label });

// ---- Mode conducteur
export const applyAsDriver = () => post('/drivers/apply');
export const getDriver = () => get<DriverProfile>('/drivers/me');
export const documentUploadUrl = (contentType: 'image/jpeg' | 'image/png' | 'application/pdf') => post<PresignedUpload>('/drivers/documents/upload-url', { contentType });
export const registerDocument = (d: { type: DocumentType; storageKey: string; expiresAt?: string; vehicleId?: string }) => post('/drivers/documents', d);
export const listVehicles = () => get<Vehicle[]>('/vehicles');
export const createVehicle = (v: Omit<Vehicle, 'id'>) => post<Vehicle>('/vehicles', v);
export const deleteVehicle = (id: string) => del(`/vehicles/${id}`);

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
export const createTrip = (t: NewTrip) => post<Trip>('/trips', { ...t, departureAt: t.departureAt.toISOString(), preexistingDeclared: true });
export const myTrips = (status?: TripStatus) => get<Trip[]>('/trips/mine', { status });
export const cancelTrip = (id: string) => post<{ cancelled: true; notified: number }>(`/trips/${id}/cancel`);
export const startTrip = (id: string) => post(`/trips/${id}/start`);
export const completeTrip = (id: string) => post(`/trips/${id}/complete`);
export const sendPosition = (id: string, p: LatLng) => post(`/trips/${id}/position`, p);
export const tripBookings = (tripId: string) => get<TripBooking[]>(`/trips/${tripId}/bookings`);
export const acceptBooking = (id: string) => post<Booking>(`/bookings/${id}/accept`);
export const rejectBooking = (id: string, reason?: string) => post<Booking>(`/bookings/${id}/reject`, { reason });
export const markNoShow = (id: string) => post(`/bookings/${id}/no-show`);

export interface NewRecurring extends Omit<NewTrip, 'departureAt'> {
  weekdays: number[];
  departureTime: string;
}
export const createRecurring = (t: NewRecurring) => post<{ id: string; generated: number }>('/trips/recurring', { ...t, preexistingDeclared: true });
export const myRecurring = () => get<RecurringTrip[]>('/trips/recurring/mine');
export const stopRecurring = (id: string) => del<{ deactivated: true; cancelledOccurrences: number; keptWithBookings: number }>(`/trips/recurring/${id}`);

/**
 * Envoi direct d'un fichier du navigateur vers le stockage privé, avec l'autorisation signée de l'API (le fichier ne passe pas par le
 * relais). Le champ `file` doit être le DERNIER du formulaire (exigence du stockage). Type et taille (5 Mo) sont imposés par le stockage.
 */
export async function uploadToPresigned(upload: PresignedUpload, file: File, doFetch: typeof fetch = fetch): Promise<void> {
  const form = new FormData();
  for (const [k, v] of Object.entries(upload.fields)) form.append(k, v);
  form.append('file', file);
  const res = await doFetch(upload.url, { method: 'POST', body: form });
  if (!res.ok) throw new Error(res.status === 403 ? 'Fichier refusé (type ou taille non acceptés).' : "L'envoi du fichier a échoué.");
}
