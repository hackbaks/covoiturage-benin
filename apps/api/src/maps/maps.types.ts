export interface LatLng {
  lat: number;
  lng: number;
}

export interface RouteResult {
  distanceM: number;
  durationS: number;
  /** Points de l'itinéraire, du départ à l'arrivée. */
  points: LatLng[];
}

export interface PlaceSuggestion {
  label: string;
  placeId?: string;
  location?: LatLng;
}

/** Contrat commun aux fournisseurs cartographiques (Google Maps, Mapbox, simulation…). */
export abstract class MapsProvider {
  abstract autocomplete(query: string): Promise<PlaceSuggestion[]>;
  abstract geocode(address: string): Promise<PlaceSuggestion | null>;
  abstract route(origin: LatLng, destination: LatLng): Promise<RouteResult>;
}
