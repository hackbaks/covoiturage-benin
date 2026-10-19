import type { AxiosInstance } from 'axios';
import { uuidSegment } from '../lib/ids';
import { apiClient } from './instance';
import type {
  AvailableSeats, Booking, CancelResult, CancellationPolicy, CommissionConfig, DriverTripItem, HistoryItem, IdentityStatusView, LatLng, Page, PaymentMethod,
  PaymentOutcome, PayoutsResponse, PlaceHint, Quote, RatingItem, RatingSummary, Receipt, ReservationItem, SavedSearch, SeatsChangeResult, Trip, TripPreferences,
  TripReviewInput, TransactionType, Vehicle, VehicleDetail, VehicleVerificationInfo, Waypoint, PresignedUpload, SearchResponse, TripStatus,
} from './types';

/**
 * Routes des fonctionnalités de FEATURES.md DÉJÀ présentes dans apps/api (contrats lus dans les contrôleurs et DTO).
 * Notifications, incidents et remplacement : voir `pending.ts`.
 */
const h = (): AxiosInstance => apiClient().http;
const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);
const iso = (d: Date | undefined) => d?.toISOString();

// ---- Prix, commission, politique d'annulation, devis
export const getCommissionConfig = () => data<CommissionConfig>(h().get('/commissions/config'));
export const getCancellationPolicy = () => data<CancellationPolicy>(h().get('/cancellation-policy'));
export const getQuote = (tripId: string, seats: number) => data<Quote>(h().get('/bookings/quote', { params: { tripId, seats } }));

// ---- Paiement
/** `Idempotency-Key` : une clé par tentative, conservée pour les relances (voir lib/payment.ts). */
export const processPayment = (key: string, body: { bookingId: string; method: PaymentMethod; phone: string }) =>
  data<PaymentOutcome>(h().post('/payments/process', body, { headers: { 'Idempotency-Key': key } }));
/** Statut d'un paiement (interrogé pendant l'attente de validation du client). */
export const getPayment = (paymentId: string) => data<{ id: string; status: PaymentOutcome['status']; failureReason: string | null }>(h().get(`/payments/${uuidSegment(paymentId)}`));
export const getReceipt = (paymentId: string) => data<Receipt>(h().get(`/receipts/${uuidSegment(paymentId)}`));
export interface HistoryQuery { type?: TransactionType; status?: string; from?: Date; to?: Date; take?: number; skip?: number }
export const transactionsHistory = (q: HistoryQuery = {}) =>
  data<Page<HistoryItem>>(h().get('/transactions/history', { params: { ...q, from: iso(q.from), to: iso(q.to) } }));
export const exportTransactionsCsv = (q: Omit<HistoryQuery, 'take' | 'skip'> = {}) =>
  data<string>(h().get('/transactions/export', { params: { ...q, from: iso(q.from), to: iso(q.to), format: 'csv' }, responseType: 'text', transformResponse: (r) => r as string }));
export const myPayouts = (take = 20, skip = 0) => data<PayoutsResponse>(h().get('/payouts', { params: { take, skip } }));

// ---- Réservations (alias « reservations »)
export const reservationHistory = (q: { status?: string; take?: number; skip?: number } = {}) => data<Page<ReservationItem>>(h().get('/reservations/history', { params: q }));
export const reservationDetail = (id: string) => data<ReservationItem>(h().get(`/reservations/${uuidSegment(id)}`));
export const changeSeats = (id: string, seats: number) => data<SeatsChangeResult>(h().put(`/reservations/${uuidSegment(id)}`, { seats }));
export const cancelReservation = (id: string) => data<CancelResult>(h().post(`/reservations/${uuidSegment(id)}/cancel`));
export const createReservation = (b: { tripId: string; seats: number; pickupLabel?: string; dropoffLabel?: string }) => data<Booking>(h().post('/bookings', b));

// ---- Trajets du conducteur : brouillon, publication, archivage, historique
export interface TripListQuery { scope?: 'past' | 'current' | 'upcoming'; status?: TripStatus; take?: number; skip?: number }
export const listMyTrips = (q: TripListQuery = {}) => data<Page<DriverTripItem>>(h().get('/trips', { params: q }));
export const tripsHistory = (q: TripListQuery = {}) => data<Page<DriverTripItem>>(h().get('/trips/history', { params: q }));
export const publishTrip = (id: string) => data<Trip>(h().post(`/trips/${uuidSegment(id)}/publish`));
export const archiveTrip = (id: string) => data<{ archived: true }>(h().post(`/trips/${uuidSegment(id)}/archive`));
export const deleteTrip = (id: string) => data<{ deleted: true; archived: boolean }>(h().delete(`/trips/${uuidSegment(id)}`));
export interface TripUpdate { departureAt?: Date; seats?: number; fareXof?: number; notes?: string; maxDetourMin?: number; preferences?: TripPreferences; waypoints?: Waypoint[] }
export const updateTrip = (id: string, u: TripUpdate) => data<Trip>(h().put(`/trips/${uuidSegment(id)}`, { ...u, departureAt: iso(u.departureAt) }));
export const getAvailableSeats = (id: string) => data<AvailableSeats>(h().get(`/trips/${uuidSegment(id)}/available-seats`));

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
export const createTripV2 = (t: NewTripV2) => data<Trip>(h().post('/trips', { ...t, departureAt: t.departureAt.toISOString(), preexistingDeclared: true }));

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
  data<SearchResponse>(
    h().get('/trips/search', {
      params: {
        originLat: p.origin.lat, originLng: p.origin.lng, destLat: p.destination.lat, destLng: p.destination.lng, departAt: iso(p.departAt), seats: p.seats, windowMin: p.windowMin,
        originRadiusM: p.originRadiusM, destRadiusM: p.destRadiusM, minFareXof: p.minFareXof, maxFareXof: p.maxFareXof, minRating: p.minRating, vehicleBrand: p.vehicleBrand,
        vehicleColor: p.vehicleColor, verifiedOnly: p.verifiedOnly, arriveBefore: iso(p.arriveBefore), sort: p.sort,
      },
    }),
  );
export const tripSuggestions = (q: string) => data<PlaceHint[]>(h().get('/trips/search/suggestions', { params: { q } }));
export const listSavedSearches = () => data<SavedSearch[]>(h().get('/trips/search/saved'));
export const saveSearch = (s: { name?: string; origin: LatLng; destination: LatLng; originLabel?: string; destinationLabel?: string; departAt?: Date; seats?: number; filters?: Record<string, unknown>; alerts?: boolean }) =>
  data<SavedSearch>(h().post('/trips/search/saved', { ...s, departAt: iso(s.departAt) }));
export const deleteSavedSearch = (id: string) => h().delete(`/trips/search/saved/${uuidSegment(id)}`);

// ---- Identité
export const identityUploadUrl = (contentType: 'image/jpeg' | 'image/png' | 'application/pdf') => data<PresignedUpload>(h().post('/identity/upload-url', { contentType }));
export const submitIdentity = (body: { documentType: 'ID_CARD' | 'PASSPORT' | 'OTHER'; storageKey: string }) => data<{ id: string; status: string }>(h().post('/identity/verify', body));
export const identityStatus = (userId: string) => data<IdentityStatusView | { verified: boolean }>(h().get(`/users/${uuidSegment(userId)}/identity-status`));

// ---- Véhicules
export const listMyVehicles = () => data<Vehicle[]>(h().get('/vehicles'));
export const getVehicle = (id: string) => data<VehicleDetail>(h().get(`/vehicles/${uuidSegment(id)}`));
export const vehicleVerification = (id: string) => data<VehicleVerificationInfo>(h().get(`/vehicles/${uuidSegment(id)}/verification`));
export const updateVehicle = (id: string, v: Partial<Pick<Vehicle, 'plate' | 'brand' | 'model' | 'color' | 'seats' | 'active'>>) => data<Vehicle>(h().patch(`/vehicles/${uuidSegment(id)}`, v));
export const vehiclePhotoUploadUrl = (id: string, contentType: 'image/jpeg' | 'image/png') => data<PresignedUpload>(h().post(`/vehicles/${uuidSegment(id)}/photos/upload-url`, { contentType }));
export const addVehiclePhotos = (id: string, storageKeys: string[]) => data<unknown>(h().post(`/vehicles/${uuidSegment(id)}/photos`, { storageKeys }));
export const removeVehiclePhoto = (id: string, photoId: string) => h().delete(`/vehicles/${uuidSegment(id)}/photos/${uuidSegment(photoId)}`);

// ---- Évaluations
export const rateBooking = (bookingId: string, r: TripReviewInput) => data<unknown>(h().post(`/bookings/${uuidSegment(bookingId)}/review`, r));
export const ratingSummary = (userId: string) => data<RatingSummary>(h().get(`/users/${uuidSegment(userId)}/rating-summary`));
export const userRatings = (userId: string, take = 20, skip = 0) => data<Page<RatingItem>>(h().get(`/users/${uuidSegment(userId)}/ratings`, { params: { take, skip } }));
export const disputeRating = (ratingId: string, reason: string) => data<{ disputed: true }>(h().post(`/ratings/${uuidSegment(ratingId)}/dispute`, { reason }));
