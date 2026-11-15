/*
 * Copie de apps/mobile/src/api/types.ts (le mobile est un projet npm autonome : il ne peut pas importer ce fichier).
 * Ne pas modifier ici seul : le test api-types.test.ts échoue si les deux fichiers divergent.
 */
/** Types des réponses de l'API (alignés sur apps/api). Seuls les champs utilisés par l'application sont décrits. */

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Tokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

export type LegalDocument = 'TERMS' | 'PRIVACY' | 'DRIVER_CHARTER';

export interface LegalText {
  document: LegalDocument;
  title: string;
  version: string;
  /** Un paragraphe commençant par « - » est une puce. */
  paragraphs: string[];
  /** Faux tant que l'avocat n'a pas validé le texte : l'écran l'indique. */
  validated: boolean;
}

export interface LegalStatus {
  documents: { document: LegalDocument; version: string; accepted: boolean; acceptedAt: string | null }[];
  memberUpToDate: boolean;
  driverUpToDate: boolean;
}

export type IdentityStatus = 'NONE' | 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface Me {
  id: string;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  district: string | null;
  photoKey: string | null;
  consentAt: string | null;
  createdAt: string;
  identityStatus?: IdentityStatus;
  identityVerified?: boolean;
  rating?: number | null;
  ratingCount?: number;
  /** Présent sur GET /me : acceptation des textes juridiques. */
  legal?: LegalStatus;
}

export type VerificationStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'TO_COMPLETE' | 'REJECTED';
export type DocumentType = 'ID_CARD' | 'PASSPORT' | 'DRIVING_LICENSE' | 'VEHICLE_REGISTRATION' | 'INSURANCE' | 'TECHNICAL_INSPECTION' | 'OTHER';

export type VehicleVerification = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface Vehicle {
  id: string;
  plate: string;
  brand: string;
  model: string;
  color: string;
  seats: number;
  /** GET /vehicles renvoie la ligne complète. */
  active?: boolean;
  verification?: VehicleVerification;
  rejectionReason?: string | null;
}

export interface DriverDocument {
  id: string;
  type: DocumentType;
  status: VerificationStatus;
  expiresAt: string | null;
  reviewNote: string | null;
  createdAt: string;
}

export interface DriverProfile {
  userId: string;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  suspended: boolean;
  documents: DriverDocument[];
  vehicles: Vehicle[];
  eligibility: { eligible: boolean; reasons: string[] };
}

export interface PresignedUpload {
  key: string;
  url: string;
  fields: Record<string, string>;
  expiresInSeconds: number;
}

export interface PlaceSuggestion {
  label: string;
  placeId?: string;
  location?: LatLng;
}

export type TripStatus = 'DRAFT' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'ARCHIVED';
export type BookingStatus = 'AWAITING_PAYMENT' | 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

export interface Trip {
  id: string;
  driverId: string;
  originLabel: string;
  destinationLabel: string;
  departureAt: string;
  seatsTotal: number;
  seatsAvailable: number;
  maxDetourMin: number;
  fareXof: number | null;
  suggestedFareXof: number | null;
  notes: string | null;
  status: TripStatus;
  originLat?: number;
  originLng?: number;
  destinationLat?: number;
  destinationLng?: number;
  flexibleUntil?: string | null;
  preferences?: TripPreferences | null;
  waypoints?: { seq: number; label: string; isMeetingPoint: boolean }[];
  full?: boolean;
  phase?: string;
  /** Prix, commission et total pour une place (GET /trips/:id). */
  pricing?: Quote;
  vehicle?: TripVehicle;
  driver?: { id: string; firstName: string | null; verified: boolean; identityVerified?: boolean; rating: number | null; ratingCount: number };
}

export interface Factor {
  code: 'proximity' | 'itinerary' | 'time' | 'detour' | 'seats' | 'reliability';
  value: number;
  label: string;
}

export interface SearchResult {
  tripId: string;
  /** Compatibilité de 0 à 100 — pas une probabilité de réussite. */
  score: number;
  factors: Factor[];
  detourMin: number;
  departureAt: string;
  originLabel: string;
  destinationLabel: string;
  origin: LatLng;
  destination: LatLng;
  seatsAvailable: number;
  fareXof: number | null;
  driver: { id: string; firstName: string | null; verified: boolean; identityVerified?: boolean; rating: number | null; ratingCount: number };
  vehicle: TripVehicle | null;
  farePerPassengerXof?: number | null;
  totalFareXof?: number | null;
  seatsRequested?: number;
}

export interface SearchResponse {
  results: SearchResult[];
  canCreateAlert: boolean;
}

export interface Booking {
  id: string;
  tripId: string;
  seats: number;
  status: BookingStatus;
  pickupLabel: string | null;
  dropoffLabel: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  createdAt: string;
  trip?: {
    id: string;
    originLabel: string;
    destinationLabel: string;
    departureAt: string;
    status: TripStatus;
    fareXof: number | null;
    driver: { user: { firstName: string | null } };
  };
}

export interface TripBooking {
  id: string;
  status: BookingStatus;
  seats: number;
  pickupLabel: string | null;
  dropoffLabel: string | null;
  expiresAt: string | null;
  createdAt: string;
  passenger: { id: string; firstName: string | null };
}

export interface Message {
  id: string;
  senderId: string;
  body: string;
  predefinedKey: string | null;
  createdAt: string;
}

export interface QuickMessage {
  key: string;
  text: string;
}

export interface Reputation {
  id: string;
  firstName: string | null;
  rating: number | null;
  ratingCount: number;
  completedTripsAsDriver: number;
  completedTripsAsPassenger: number;
  driverCancellationRate: number;
  comments: { rating: number; comment: string; createdAt: string }[];
}

export interface EmergencyResponse {
  eventId: string;
  numbers: { label: string; number: string }[];
  message: string;
}

export interface ShareLink {
  id: string;
  url: string;
  expiresAt: string;
}

export interface RecurringTrip {
  id: string;
  originLabel: string;
  destinationLabel: string;
  weekdays: number[];
  departureTime: string;
  seats: number;
  active: boolean;
}

// ---------------------------------------------------------------------------------------------- fonctionnalités FEATURES.md

export interface TripVehicle {
  id?: string;
  brand: string;
  model: string;
  color: string;
  /** Présente seulement pour le conducteur et les passagers acceptés. */
  plate?: string;
  seats?: number;
  verified?: boolean;
  /** Liens signés de courte durée. */
  photos?: string[];
}

export interface TripPreferences {
  smoking?: boolean;
  music?: 'NONE' | 'LOW' | 'ANY';
  pets?: boolean;
  luggage?: 'NONE' | 'SMALL' | 'LARGE';
  conversation?: 'QUIET' | 'CHAT' | 'ANY';
  airConditioning?: boolean;
}

export interface Waypoint {
  label: string;
  lat: number;
  lng: number;
}

export interface CommissionPolicy {
  mode: 'PERCENT' | 'FIXED';
  value: number;
  chargedTo: 'DRIVER' | 'PASSENGER';
}

export interface CommissionConfig {
  commission: CommissionPolicy;
  paymentsEnabled: boolean;
}

export interface CancellationTier {
  minHours: number;
  penaltyPct: number;
}

export interface CancellationPolicy {
  tiers: CancellationTier[];
}

export interface Quote {
  tripId?: string;
  seatsAvailable?: number;
  priceXof: number;
  seats: number;
  subtotalXof: number;
  commissionXof: number;
  passengerPaysXof: number;
  driverNetXof: number;
  commission: CommissionPolicy;
  paymentRequired: boolean;
  cancellationPolicy: CancellationPolicy;
}

export type PaymentMethod = 'MTN_MOMO' | 'MOOV_MONEY' | 'ORANGE_MONEY';

/** Paiement tel que renvoyé par GET /payments/:id (champs utiles au suivi d'un paiement en attente). */
export interface PaymentRecord {
  id: string;
  bookingId: string;
  status: 'PENDING' | 'HELD' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'RELEASED' | 'DISPUTED';
  subtotalXof: number;
  commissionXof: number;
  passengerPaysXof: number;
  driverNetXof: number;
  method: string;
  payerPhoneMasked: string | null;
  failureReason: string | null;
  booking?: { status: string };
}

export interface PaymentOutcome {
  paymentId: string;
  bookingId: string;
  /** PENDING : le client n'a pas encore confirmé sur son téléphone (paiement Mobile Money asynchrone). */
  status: 'HELD' | 'FAILED' | 'REFUNDED' | 'PENDING';
  bookingStatus: string;
  amounts: { subtotalXof: number; commissionXof: number; passengerPaysXof: number; driverNetXof: number };
  method: string;
  payerPhoneMasked: string | null;
  failureReason: string | null;
}

export interface Receipt {
  receiptNumber: string;
  issuedAt: string;
  paymentId: string;
  status: string;
  trip: { id: string; from: string; to: string; departureAt: string; seats: number; pricePerSeatXof: number };
  passenger: string | null;
  driver: string | null;
  method: string;
  payerPhoneMasked: string | null;
  amounts: { subtotalXof: number; commissionXof: number; passengerPaysXof: number; driverNetXof: number; refundedXof: number };
  refunds: { id: string; amountXof: number; processedAt: string | null; reason: string }[];
  payout: { amountXof: number; status: string; paidAt: string | null } | null;
}

export type TransactionType = 'PAYMENT' | 'REFUND' | 'PAYOUT';

export interface HistoryItem {
  type: TransactionType;
  id: string;
  paymentId: string;
  at: string;
  amountXof: number;
  status: string;
  tripId: string;
  route: string;
  priceXof?: number;
  commissionXof?: number;
  driverNetXof?: number;
  reason?: string;
}

export interface Page<T> {
  total: number;
  take: number;
  skip: number;
  items: T[];
}

export interface PayoutsResponse {
  upcomingXof: number;
  frozenXof: number;
  paidXof: number;
  items: { id: string; paymentId: string; amountXof: number; status: string; scheduledFor: string; paidAt: string | null; priceXof: number; commissionXof: number; trip: string; tripId: string }[];
  take: number;
  skip: number;
}

/** Trajet tel que renvoyé par GET /trips et GET /trips/history (conducteur). */
export interface DriverTripItem {
  id: string;
  originLabel: string;
  destinationLabel: string;
  departureAt: string;
  status: TripStatus;
  seatsTotal: number;
  seatsAvailable: number;
  fareXof: number | null;
  full?: boolean;
  phase?: string;
  passengerCount?: number;
  seatsBooked?: number;
  pendingRequests?: number;
}

export interface AvailableSeats {
  tripId: string;
  status: TripStatus;
  seatsTotal: number;
  seatsAvailable: number;
  full: boolean;
  bookable: boolean;
  asOf: string;
}

export interface PlaceHint {
  label: string;
  kind: 'MEETING_POINT' | 'FREQUENT';
  zone?: string;
  lat?: number;
  lng?: number;
  trips?: number;
}

export interface SavedSearch {
  id: string;
  name: string | null;
  createdAt: string;
  criteria: {
    origin: LatLng;
    destination: LatLng;
    originLabel?: string;
    destinationLabel?: string;
    departAt?: string;
    seats: number;
    radiusM: number;
    alerts: boolean;
    filters: Record<string, unknown>;
  };
}

/** Réservation telle que renvoyée par GET /reservations/:id et /reservations/history. */
export interface ReservationItem {
  id: string;
  tripId: string;
  seats: number;
  status: BookingStatus;
  pickupLabel: string | null;
  dropoffLabel: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  createdAt: string;
  phase: 'UPCOMING' | 'CURRENT' | 'PAST';
  trip: { id: string; originLabel: string; destinationLabel: string; departureAt: string; status: TripStatus; fareXof: number | null };
  driver: { id: string; firstName: string | null };
  vehicle: { brand: string; model: string; color: string } | null;
  reviewGiven: { id: string; rating: number } | null;
  reviewReceived: { id: string; rating: number; comment: string | null } | null;
}

export interface SeatsChangeResult {
  booking: Booking;
  changed: boolean;
  paymentAdjustment: { code: string; deltaXof: number; handled: boolean } | null;
}

export interface CancelResult {
  cancelled: true;
  refund?: { refundXof: number; penaltyXof: number };
}

export interface RatingSummary {
  average: number | null;
  count: number;
  distribution: Record<string, number>;
  criteria: Record<string, number | null>;
  recentComments: { rating: number; comment: string | null; createdAt: string }[];
}

export interface RatingItem {
  id: string;
  rating: number;
  punctuality: number | null;
  respect: number | null;
  communication: number | null;
  driving: number | null;
  commitment: number | null;
  tripQuality: number | null;
  comment: string | null;
  createdAt: string;
  authorFirstName: string | null;
  fromRole: 'DRIVER' | 'PASSENGER';
}

export interface TripReviewInput {
  rating: number;
  punctuality?: number;
  respect?: number;
  commitment?: number;
  communication?: number;
  tripQuality?: number;
  driving?: number;
  comment?: string;
}

// ------------------------------------------------------------- contrats NON VÉRIFIÉS (notifications, incidents, remplacement)
// Écrits d'après FEATURES.md : à rapprocher de l'API quand elle sera livrée (tout est centralisé dans api/pending.ts).

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  readAt: string | null;
  archivedAt: string | null;
  createdAt: string;
}

export interface NotificationPreferences {
  /** Types désactivés (les autres sont actifs). */
  disabledTypes: string[];
  channels: { push: boolean; sms: boolean; email: boolean };
  quietHours: { enabled: boolean; start: string; end: string };
}

export type IncidentCategory = 'BEHAVIOR' | 'FRAUD' | 'SAFETY' | 'PAYMENT' | 'BOOKING_DISPUTE' | 'VEHICLE_CONDITION' | 'GPS' | 'OTHER';
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'CRITICAL';
export type IncidentStatus = 'OPEN' | 'WAITING_DETAILS' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';

export interface IncidentMessage {
  id: string;
  authorRole: 'USER' | 'TEAM';
  body: string;
  createdAt: string;
}

export interface Incident {
  id: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  description: string;
  bookingId?: string | null;
  tripId?: string | null;
  createdAt: string;
  resolution?: string | null;
  messages?: IncidentMessage[];
}

export interface ReplacementOffer {
  id: string;
  tripId: string;
  status: 'OFFERED' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  originLabel: string;
  destinationLabel: string;
  departureAt: string;
  seatsAvailable: number;
  fareXof: number | null;
  driverFirstName: string | null;
  driverRating: number | null;
}

export interface VehiclePhoto {
  id: string;
  position: number;
  /** Lien signé de courte durée. */
  url: string;
}

/** GET /vehicles/:id (propriétaire) : le véhicule, son badge et ses photos signées. */
export interface VehicleDetail extends Vehicle {
  verified: boolean;
  photos: VehiclePhoto[];
}

export interface VehicleVerificationInfo {
  verification: VehicleVerification;
  verified: boolean;
  rejectionReason: string | null;
  verifiedAt: string | null;
  photoCount: number;
  documents: { id: string; type: DocumentType; status: VerificationStatus; expiresAt: string | null; reviewNote: string | null }[];
}

export interface IdentityStatusView {
  status: IdentityStatus;
  verified: boolean;
  verifiedAt: string | null;
  rejectionReason: string | null;
  submittedAt: string | null;
}
