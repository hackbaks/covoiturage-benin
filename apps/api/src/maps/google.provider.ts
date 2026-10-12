import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { decodePolyline } from './geo';
import { LatLng, MapsProvider, PlaceSuggestion, RouteResult } from './maps.types';

type FetchLike = typeof fetch;

/**
 * Google Maps Platform (Places, Geocoding, Routes). La clé reste côté serveur.
 * Les champs demandés sont limités au strict nécessaire (masque de champs) pour maîtriser la facturation.
 */
@Injectable()
export class GoogleMapsProvider extends MapsProvider {
  private readonly logger = new Logger(GoogleMapsProvider.name);

  constructor(
    private readonly apiKey: string,
    private readonly http: FetchLike = fetch,
  ) {
    super();
  }

  private async call(url: string, init: RequestInit): Promise<any> {
    try {
      const res = await this.http(url, { ...init, signal: AbortSignal.timeout(8000) });
      if (!res.ok) {
        this.logger.warn(`Google Maps ${res.status} sur ${new URL(url).pathname}`);
        throw new Error(String(res.status));
      }
      return await res.json();
    } catch {
      throw new ServiceUnavailableException('Service cartographique indisponible');
    }
  }

  async autocomplete(query: string): Promise<PlaceSuggestion[]> {
    const data = await this.call('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': this.apiKey },
      body: JSON.stringify({ input: query, includedRegionCodes: ['bj'], languageCode: 'fr' }),
    });
    return (data.suggestions ?? [])
      .filter((s: any) => s.placePrediction)
      .map((s: any) => ({ label: s.placePrediction.text?.text ?? '', placeId: s.placePrediction.placeId }));
  }

  async geocode(address: string): Promise<PlaceSuggestion | null> {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&region=bj&language=fr&key=${this.apiKey}`;
    const data = await this.call(url, { method: 'GET' });
    const hit = data.results?.[0];
    if (!hit) return null;
    return { label: hit.formatted_address, placeId: hit.place_id, location: { lat: hit.geometry.location.lat, lng: hit.geometry.location.lng } };
  }

  async route(origin: LatLng, destination: LatLng): Promise<RouteResult> {
    const wp = (p: LatLng) => ({ location: { latLng: { latitude: p.lat, longitude: p.lng } } });
    const data = await this.call('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': this.apiKey,
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({ origin: wp(origin), destination: wp(destination), travelMode: 'DRIVE', routingPreference: 'TRAFFIC_UNAWARE' }),
    });
    const route = data.routes?.[0];
    if (!route) throw new ServiceUnavailableException('Aucun itinéraire trouvé');
    return {
      distanceM: route.distanceMeters,
      durationS: parseInt(String(route.duration), 10),
      points: decodePolyline(route.polyline.encodedPolyline),
    };
  }
}
