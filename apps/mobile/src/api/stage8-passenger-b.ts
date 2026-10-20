/**
 * Étape 8 — recherche et réservation (passenger-b) : mode de réservation et devise.
 * Composition au-dessus de l'existant : `searchTripsV2` reste la recherche par défaut (sans filtre de mode).
 */
import type { BookingMode } from '../lib/booking-mode';
import type { TripSearchParams } from './features';
import { apiClient } from './instance';
import type { SearchResponse, SearchResult, Trip } from './types';

/** Résultat de recherche enrichi : `bookingMode` est renvoyé par l'API ; la devise n'y figure pas (voir rapport). */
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
