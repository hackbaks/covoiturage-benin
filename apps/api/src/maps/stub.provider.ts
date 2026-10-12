import { Injectable } from '@nestjs/common';
import { haversineM } from './geo';
import { LatLng, MapsProvider, PlaceSuggestion, RouteResult } from './maps.types';

const PLACES: { label: string; location: LatLng }[] = [
  { label: 'Cotonou', location: { lat: 6.3703, lng: 2.3912 } },
  { label: 'Porto-Novo', location: { lat: 6.4969, lng: 2.6289 } },
  { label: 'Abomey-Calavi', location: { lat: 6.4485, lng: 2.3556 } },
  { label: 'Sèmè-Podji', location: { lat: 6.3833, lng: 2.6167 } },
  { label: 'Ouidah', location: { lat: 6.3667, lng: 2.085 } },
  { label: 'Bohicon', location: { lat: 7.1783, lng: 2.0667 } },
  { label: 'Parakou', location: { lat: 9.3372, lng: 2.6303 } },
  { label: 'Lokossa', location: { lat: 6.6386, lng: 1.7167 } },
];

const strip = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Fournisseur de développement et de test : aucune requête externe. Interdit en production. */
@Injectable()
export class StubMapsProvider extends MapsProvider {
  async autocomplete(query: string): Promise<PlaceSuggestion[]> {
    const q = strip(query);
    return PLACES.filter((p) => strip(p.label).includes(q)).map((p) => ({ ...p, placeId: `stub:${p.label}` }));
  }

  async geocode(address: string): Promise<PlaceSuggestion | null> {
    return (await this.autocomplete(address))[0] ?? null;
  }

  async route(origin: LatLng, destination: LatLng): Promise<RouteResult> {
    const steps = 20;
    const points = Array.from({ length: steps + 1 }, (_, i) => ({
      lat: origin.lat + ((destination.lat - origin.lat) * i) / steps,
      lng: origin.lng + ((destination.lng - origin.lng) * i) / steps,
    }));
    const distanceM = Math.round(haversineM(origin, destination) * 1.3); // coefficient route / vol d'oiseau
    return { distanceM, durationS: Math.round(distanceM / (40_000 / 3600)), points };
  }
}
