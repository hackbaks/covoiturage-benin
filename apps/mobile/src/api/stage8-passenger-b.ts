/**
 * Étape 8 — recherche et réservation (passenger-b) : mode de réservation et devise.
 * Composition au-dessus de l'existant : `searchTripsV2` reste la recherche par défaut (sans filtre de mode).
 */
import type { BookingMode } from '../lib/booking-mode';
import type { TripSearchParams } from './features';
import { apiClient } from './instance';
import { normalizeOffer, normalizePreferences, toList } from './pending';
import type { CancellationPolicy, NotificationPreferences, PaymentOutcome, Quote, Receipt, ReplacementOffer, ReservationItem, SearchResponse, SearchResult, Trip } from './types';

/** Résultat de recherche enrichi : `bookingMode` et `currencyCode` (devise du pays du trajet) sont renvoyés par l'API. */
export type SearchResultB = SearchResult & { bookingMode?: BookingMode; currencyCode?: string };
/** Détail d'un trajet : `bookingMode` et `currencyCode` viennent de la ligne du trajet renvoyée par GET /trips/:id. */
export type TripB = Trip & { bookingMode?: BookingMode; currencyCode?: string };

export interface TripSearchParamsB extends TripSearchParams {
  bookingMode?: BookingMode;
}

/** Recherche filtrée par mode de réservation (AUTOMATIC | MANUAL) ; mêmes paramètres que `searchTripsV2`. */
export async function searchTripsByBookingMode(p: TripSearchParamsB): Promise<SearchResponse> {
  const iso = (d?: Date) => (d ? d.toISOString() : undefined);
  const r = await apiClient().http.get<SearchResponse>('/trips/search', {
    params: {
      originLat: p.origin.lat, originLng: p.origin.lng, destLat: p.destination.lat, destLng: p.destination.lng, departAt: iso(p.departAt), seats: p.seats, windowMin: p.windowMin,
      originRadiusM: p.originRadiusM, destRadiusM: p.destRadiusM, minFareXof: p.minFareXof, maxFareXof: p.maxFareXof, minRating: p.minRating, vehicleBrand: p.vehicleBrand,
      vehicleColor: p.vehicleColor, verifiedOnly: p.verifiedOnly, arriveBefore: iso(p.arriveBefore), sort: p.sort, bookingMode: p.bookingMode,
    },
  });
  return r.data;
}

// ---- Étape 8 (C1, C2, C6, C7, C9) : règles figées, cause d'annulation, devise, version des règles

/** Palier du barème FIGÉ d'une réservation (`GET /reservations/:id`) : `maxHours` est null pour le palier le plus long. */
export interface FrozenCancellationTier {
  minHours: number;
  maxHours: number | null;
  refundPercent: number;
}

/** Règles d'annulation acceptées à la réservation (jamais celles en vigueur aujourd'hui) + simulation « si j'annule maintenant ». */
export interface FrozenCancellationPolicy {
  version: number;
  tiers: FrozenCancellationTier[];
  /** Valeur brute utilisée par le barème (peut être négative après le départ). */
  hoursBeforeDeparture: number;
  /** Montant remboursé si le passager annule maintenant ; null si l'annulation n'est plus possible, ou pour le conducteur. */
  refundIfCancelledNowXof: number | null;
}

export type CancelCause = 'DRIVER_SUSPENDED' | 'DOCUMENT_EXPIRED' | 'ADMIN' | 'DRIVER';

/** Montant payé / remboursé (vue passager) ; redéclaré ici pour ne pas dépendre de `stage8-passenger-a`. */
export interface ReservationPaymentViewB {
  id: string;
  status: string;
  totalXof: number;
  refundedXof: number;
  paidXof: number;
}

/**
 * `GET /reservations/:id` : réservation + règles figées. Redéclare les champs de `ReservationDetailV2` (autre fichier)
 * pour que cet écran ne dépende que de ce fichier.
 */
export type ReservationDetailB = Omit<ReservationItem, 'trip'> & {
  /** Devise du trajet, à la racine et dans le résumé `trip` (`GET /reservations/:id` et historique). */
  currencyCode?: string | null;
  trip: ReservationItem['trip'] & { currencyCode?: string | null };
  bookingModeSnapshot?: 'AUTOMATIC' | 'MANUAL' | null;
  cancelledBy?: 'PASSENGER' | 'DRIVER' | 'SYSTEM' | null;
  /** Renseignée seulement pour une annulation côté conducteur ou administration. */
  cancelCause?: CancelCause | null;
  decidedAt?: string | null;
  payment?: ReservationPaymentViewB | null;
  paymentStatus?: string | null;
  cancellationPolicy?: FrozenCancellationPolicy;
  /** Numéro de la version de commission acceptée à la réservation. */
  commissionVersion?: number;
};

/** Devis `GET /bookings/quote` : devise du trajet et numéros de version des règles en vigueur. */
export type QuoteB = Quote & { currencyCode?: string; commissionVersion?: number; cancellationVersion?: number };

/** Barème avec ou sans numéro de version (repli : barème en vigueur). */
export type CancellationPolicyB = CancellationPolicy & { version?: number };

/** Préférences + listes renvoyées par `GET /notifications/preferences` (types désactivables / toujours envoyés). */
export interface NotificationPreferencesB extends NotificationPreferences {
  /** Types que l'API accepte de désactiver ; null si la réponse ne le précise pas. */
  mutableTypes: string[] | null;
  alwaysDeliveredTypes: string[];
}

const strings = (v: unknown): string[] | null => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null);

export function normalizePreferencesB(raw: unknown): NotificationPreferencesB {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { ...normalizePreferences(raw), mutableTypes: strings(r.mutableTypes), alwaysDeliveredTypes: strings(r.alwaysDeliveredTypes) ?? [] };
}

export async function getNotificationPreferencesB(): Promise<NotificationPreferencesB> {
  const r = await apiClient().http.get<unknown>('/notifications/preferences');
  return normalizePreferencesB(r.data);
}

/** Reçu `GET /receipts/:paymentId` : devise du paiement et version de commission figée par la réservation (0 = valeur par défaut du code). */
export type ReceiptB = Receipt & { currencyCode?: string | null; commissionVersion?: number | null };

/** Résultat de `POST /payments/process` : `currencyCode` peut manquer sur d'anciennes réponses idempotentes. */
export type PaymentOutcomeB = PaymentOutcome & { currencyCode?: string | null };

/** Proposition de remplacement : devise du trajet proposé. */
export type ReplacementOfferB = ReplacementOffer & { currencyCode?: string | null };

/** Propositions de remplacement (`GET /trips/search-alternatives/:bookingId`) avec la devise de chaque trajet proposé. */
export async function searchAlternativesB(bookingId: string): Promise<ReplacementOfferB[]> {
  const raw = (await apiClient().http.get<unknown>(`/trips/search-alternatives/${bookingId}`)).data;
  const list = toList(raw);
  const out: ReplacementOfferB[] = [];
  for (const item of list) {
    const o = normalizeOffer(item);
    if (!o) continue;
    const cur = (item as { currencyCode?: unknown }).currencyCode;
    out.push({ ...o, currencyCode: typeof cur === 'string' && cur ? cur : null });
  }
  return out.slice(0, 3);
}
