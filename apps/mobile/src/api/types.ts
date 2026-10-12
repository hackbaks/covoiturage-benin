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

export interface Me {
  id: string;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  district: string | null;
  photoKey: string | null;
  consentAt: string | null;
  createdAt: string;
  /** Présent sur GET /me : acceptation des textes juridiques. */
  legal?: LegalStatus;
}

export type VerificationStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'VERIFIED' | 'TO_COMPLETE' | 'REJECTED';
export type DocumentType = 'ID_CARD' | 'DRIVING_LICENSE' | 'VEHICLE_REGISTRATION' | 'INSURANCE' | 'OTHER';

export interface Vehicle {
  id: string;
  plate: string;
  brand: string;
  model: string;
  color: string;
  seats: number;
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

export type TripStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type BookingStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'CANCELLED';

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
  vehicle?: { brand: string; model: string; color: string; plate?: string; seats: number };
  driver?: { id: string; firstName: string | null; verified: boolean; rating: number | null; ratingCount: number };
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
  driver: { id: string; firstName: string | null; verified: boolean; rating: number | null; ratingCount: number };
  vehicle: { brand: string; model: string; color: string } | null;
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
