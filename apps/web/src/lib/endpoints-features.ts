import { api } from './client';
import type {
  AvailableSeats, Booking, CancelResult, CancellationPolicy, CommissionConfig, DriverTripItem, HistoryItem, IdentityStatusView, LatLng, Page, PaymentMethod,
  PaymentOutcome, PaymentRecord, PayoutsResponse, PlaceHint, Quote, RatingItem, RatingSummary, Receipt, ReservationItem, SavedSearch, SeatsChangeResult, Trip, TripPreferences,
  TripReviewInput, TransactionType, Vehicle, VehicleDetail, VehicleVerificationInfo, Waypoint, PresignedUpload, SearchResponse, TripStatus,
} from './api-types';

/**
 * Jumeau de apps/mobile/src/api/features.ts : routes des fonctionnalités de FEATURES.md (contrats lus dans les contrôleurs et DTO de apps/api).
 * Notifications, incidents et remplacement : voir `endpoints-pending.ts`.
 */
type Query = Record<string, string | number | boolean | undefined | null>;
/** `object` et non `Query` : les interfaces de requête (TripListQuery…) n'ont pas de signature d'index ; le client ignore les valeurs vides. */
const get = <T>(path: string, query?: object) => api<T>(path, { query: query as Query });
const post = <T = unknown>(path: string, body?: unknown, extra: { idempotencyKey?: string } = {}) => api<T>(path, { method: 'POST', body, ...extra });
const put = <T = unknown>(path: string, body?: unknown) => api<T>(path, { method: 'PUT', body });
const patch = <T = unknown>(path: string, body?: unknown) => api<T>(path, { method: 'PATCH', body });
const del = <T = unknown>(path: string) => api<T>(path, { method: 'DELETE' });
const iso = (d: Date | undefined) => d?.toISOString();

// ---- Prix, commission, politique d'annulation, devis
export const getCommissionConfig = () => get<CommissionConfig>('/commissions/config');
export const getCancellationPolicy = () => get<CancellationPolicy>('/cancellation-policy');
export const getQuote = (tripId: string, seats: number) => get<Quote>('/bookings/quote', { tripId, seats });

// ---- Paiement
/** `Idempotency-Key` : une clé par tentative, conservée pour les relances (voir lib/payment.ts). */
export const getPayment = (id: string) => get<PaymentRecord>(`/payments/${id}`);
export const processPayment = (key: string, body: { bookingId: string; method: PaymentMethod; phone: string }) => post<PaymentOutcome>('/payments/process', body, { idempotencyKey: key });
export const getReceipt = (paymentId: string) => get<Receipt>(`/receipts/${paymentId}`);
export interface HistoryQuery { type?: TransactionType; status?: string; from?: Date; to?: Date; take?: number; skip?: number }
export const transactionsHistory = (q: HistoryQuery = {}) => get<Page<HistoryItem>>('/transactions/history', { ...q, from: iso(q.from), to: iso(q.to) });
/** Export CSV : réponse en texte brut. */
export const exportTransactionsCsv = (q: Omit<HistoryQuery, 'take' | 'skip'> = {}) =>
  api<string>('/transactions/export', { query: { ...q, from: iso(q.from), to: iso(q.to), format: 'csv' }, text: true });
export const myPayouts = (take = 20, skip = 0) => get<PayoutsResponse>('/payouts', { take, skip });

// ---- Réservations (alias « reservations »)
export const reservationHistory = (q: { status?: string; take?: number; skip?: number } = {}) => get<Page<ReservationItem>>('/reservations/history', q);
export const reservationDetail = (id: string) => get<ReservationItem>(`/reservations/${id}`);
export const changeSeats = (id: string, seats: number) => put<SeatsChangeResult>(`/reservations/${id}`, { seats });
export const cancelReservation = (id: string) => post<CancelResult>(`/reservations/${id}/cancel`);
export const createReservation = (b: { tripId: string; seats: number; pickupLabel?: string; dropoffLabel?: string }) => post<Booking>('/bookings', b);

// ---- Trajets du conducteur : brouillon, publication, archivage, historique
export interface TripListQuery { scope?: 'past' | 'current' | 'upcoming'; status?: TripStatus; take?: number; skip?: number }
export const listMyTrips = (q: TripListQuery = {}) => get<Page<DriverTripItem>>('/trips', q);
export const tripsHistory = (q: TripListQuery = {}) => get<Page<DriverTripItem>>('/trips/history', q);
export const publishTrip = (id: string) => post<Trip>(`/trips/${id}/publish`);
export const archiveTrip = (id: string) => post<{ archived: true }>(`/trips/${id}/archive`);
export const deleteTrip = (id: string) => del<{ deleted: true; archived: boolean }>(`/trips/${id}`);
export interface TripUpdate { departureAt?: Date; seats?: number; fareXof?: number; notes?: string; maxDetourMin?: number; preferences?: TripPreferences; waypoints?: Waypoint[] }
export const updateTrip = (id: string, u: TripUpdate) => put<Trip>(`/trips/${id}`, { ...u, departureAt: iso(u.departureAt) });
export const getAvailableSeats = (id: string) => get<AvailableSeats>(`/trips/${id}/available-seats`);

export interface NewTripV2 {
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
  draft?: boolean;
  preferences?: TripPreferences;
  waypoints?: Waypoint[];
}
export const createTripV2 = (t: NewTripV2) => post<Trip>('/trips', { ...t, departureAt: t.departureAt.toISOString(), preexistingDeclared: true });

// ---- Recherche étendue
export interface TripSearchParams {
  origin: LatLng;
  destination: LatLng;
  departAt: Date;
  seats: number;
  windowMin?: number;
  originRadiusM?: number;
  destRadiusM?: number;
  minFareXof?: number;
  maxFareXof?: number;
  minRating?: number;
  vehicleBrand?: string;
  vehicleColor?: string;
  verifiedOnly?: boolean;
  arriveBefore?: Date;
  sort?: 'relevance' | 'price' | 'time';
}
export const searchTripsV2 = (p: TripSearchParams) =>
  get<SearchResponse>('/trips/search', {
    originLat: p.origin.lat, originLng: p.origin.lng, destLat: p.destination.lat, destLng: p.destination.lng, departAt: iso(p.departAt), seats: p.seats, windowMin: p.windowMin,
    originRadiusM: p.originRadiusM, destRadiusM: p.destRadiusM, minFareXof: p.minFareXof, maxFareXof: p.maxFareXof, minRating: p.minRating, vehicleBrand: p.vehicleBrand,
    vehicleColor: p.vehicleColor, verifiedOnly: p.verifiedOnly, arriveBefore: iso(p.arriveBefore), sort: p.sort,
  });
export const tripSuggestions = (q: string) => get<PlaceHint[]>('/trips/search/suggestions', { q });
export const listSavedSearches = () => get<SavedSearch[]>('/trips/search/saved');
export const saveSearch = (s: { name?: string; origin: LatLng; destination: LatLng; originLabel?: string; destinationLabel?: string; departAt?: Date; seats?: number; filters?: Record<string, unknown>; alerts?: boolean }) =>
  post<SavedSearch>('/trips/search/saved', { ...s, departAt: iso(s.departAt) });
export const deleteSavedSearch = (id: string) => del(`/trips/search/saved/${id}`);

// ---- Identité
export const identityUploadUrl = (contentType: 'image/jpeg' | 'image/png' | 'application/pdf') => post<PresignedUpload>('/identity/upload-url', { contentType });
export const submitIdentity = (body: { documentType: 'ID_CARD' | 'PASSPORT' | 'OTHER'; storageKey: string }) => post<{ id: string; status: string }>('/identity/verify', body);
export const identityStatus = (userId: string) => get<IdentityStatusView | { verified: boolean }>(`/users/${userId}/identity-status`);

// ---- Véhicules
export const listMyVehicles = () => get<Vehicle[]>('/vehicles');
export const getVehicle = (id: string) => get<VehicleDetail>(`/vehicles/${id}`);
export const vehicleVerification = (id: string) => get<VehicleVerificationInfo>(`/vehicles/${id}/verification`);
export const updateVehicle = (id: string, v: Partial<Pick<Vehicle, 'plate' | 'brand' | 'model' | 'color' | 'seats' | 'active'>>) => patch<Vehicle>(`/vehicles/${id}`, v);
export const vehiclePhotoUploadUrl = (id: string, contentType: 'image/jpeg' | 'image/png') => post<PresignedUpload>(`/vehicles/${id}/photos/upload-url`, { contentType });
export const addVehiclePhotos = (id: string, storageKeys: string[]) => post<unknown>(`/vehicles/${id}/photos`, { storageKeys });
export const removeVehiclePhoto = (id: string, photoId: string) => del(`/vehicles/${id}/photos/${photoId}`);

// ---- Évaluations
export const rateBooking = (bookingId: string, r: TripReviewInput) => post<unknown>(`/bookings/${bookingId}/review`, r);
export const ratingSummary = (userId: string) => get<RatingSummary>(`/users/${userId}/rating-summary`);
export const userRatings = (userId: string, take = 20, skip = 0) => get<Page<RatingItem>>(`/users/${userId}/ratings`, { take, skip });
export const disputeRating = (ratingId: string, reason: string) => post<{ disputed: true }>(`/ratings/${ratingId}/dispute`, { reason });
