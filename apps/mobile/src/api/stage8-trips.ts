/**
 * Étape 8 — contrats API ajoutés pour les écrans de trajets du conducteur (B7, B8, B9).
 * Les fonctions d'écriture existantes (`createTripV2`, `updateTrip`, `createRecurring`) étalent déjà leur charge utile dans la
 * requête : les types ci-dessous l'étendent par composition (`bookingMode`, `corridorId`) sans toucher à `features.ts`.
 */
import type { AxiosInstance } from 'axios';
import type { BookingMode } from '../lib/booking-mode';
import type { NewTripV2, TripUpdate } from './features';
import { apiClient } from './instance';
import type { Trip } from './types';

const h = (): AxiosInstance => apiClient().http;
const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

/** Création : `bookingMode` (CreateTripDto) et `corridorId` (corridor ouvert visé, sinon détecté par l'API). */
export interface NewTripV3 extends NewTripV2 {
  bookingMode?: BookingMode;
  corridorId?: string;
}

/** Modification : le mode se change tant que le trajet n'est pas parti (UpdateTripDto). */
export interface TripUpdateV3 extends TripUpdate {
  bookingMode?: BookingMode;
}

/** Trajet tel que `GET /trips/:id` le renvoie : colonnes du trajet non typées dans `Trip`. */
export type TripV3 = Trip & {
  bookingMode?: BookingMode | null;
  corridorId?: string | null;
  countryId?: string | null;
  currencyCode?: string | null;
};

export interface ActiveCountry { id: string; isoCode: string; name: string; currencyCode: string; timezone: string }
/** `GET /countries/:id/fare-policy` : règle de plafond du pays (le montant exact dépend du corridor ou de la distance). */
export interface FarePolicy {
  enabled: boolean;
  perKmXof: number | null;
  marginPct: number;
  /** Réglage `corridors.required` du pays : le corridor doit être choisi à la création du trajet. */
  corridorsRequired?: boolean;
  /** Devise du pays (libellé du prix). */
  currencyCode?: string;
}
/** `GET /countries/:id/corridors` : corridors ouverts, avec leur plafond de prix s'il y en a un. */
export interface OpenCorridor {
  id: string;
  displayOrder: number;
  maxFareXof: number | null;
  origin: { id: string; name: string; slug: string; lat: number; lng: number };
  destination: { id: string; name: string; slug: string; lat: number; lng: number };
}

export const listActiveCountries = () => data<ActiveCountry[]>(h().get('/countries'));
export const getFarePolicy = (countryId: string) => data<FarePolicy>(h().get(`/countries/${countryId}/fare-policy`));
export const listOpenCorridors = (countryId: string) => data<OpenCorridor[]>(h().get(`/countries/${countryId}/corridors`));

/** Dépassement du plafond de prix : 422 `FARE_ABOVE_CAP` avec le message de l'API et le plafond (`capXof`). */
export interface FareCapRejection { message: string; capXof: number | null }
