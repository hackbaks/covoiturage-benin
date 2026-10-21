/**
 * Étape 8 — configuration multi-pays et historique des règles financières : chemins et types de l'API.
 * Contrats relus dans apps/api/src/countries (countries.controller.ts) et apps/api/src/payments (payments-config.controller.ts).
 */
export const CFG = {
  countries: '/admin/countries',
  country: (id: string) => `/admin/countries/${id}`,
  countryStatus: (id: string) => `/admin/countries/${id}/status`,
  cities: (countryId: string) => `/admin/countries/${countryId}/cities`,
  cityStatus: (id: string) => `/admin/cities/${id}/status`,
  corridors: (countryId: string) => `/admin/countries/${countryId}/corridors`,
  corridorStatus: (id: string) => `/admin/corridors/${id}/status`,
  corridorFareCap: (id: string) => `/admin/corridors/${id}/fare-cap`,
  countrySettings: (countryId: string) => `/admin/countries/${countryId}/settings`,
  countrySetting: (countryId: string, key: string) => `/admin/countries/${countryId}/settings/${encodeURIComponent(key)}`,
  /** Public : pièces exigées en vigueur (contrat M3 de docs/ETAPE8_CONTRATS_API.md, peut être absent). */
  documentRequirements: (countryId: string) => `/countries/${countryId}/document-requirements`,
  /** Simulation (SUPER_ADMIN, aucune écriture) : conducteurs et véhicules qui seraient bloqués par une politique de pièces. */
  documentRequirementsPreview: (countryId: string) => `/admin/countries/${countryId}/document-requirements/preview`,
  /** Réglages en vigueur d'un pays : valeur, défaut du serveur et origine de chaque clé. */
  countrySettingsEffective: (countryId: string) => `/admin/countries/${countryId}/settings/effective`,
  farePolicy: (countryId: string) => `/countries/${countryId}/fare-policy`,
  commissionVersions: '/admin/settings/commission/versions',
  cancellationVersions: '/admin/settings/cancellation/versions',
} as const;

export type ActivationStatus = 'ACTIVE' | 'INACTIVE';

export interface CountryRow {
  id: string;
  isoCode: string;
  name: string;
  currencyCode: string;
  timezone: string;
  status: ActivationStatus;
  _count?: { cities: number; corridors: number; trips?: number; users?: number };
}

export interface CityRow {
  id: string;
  countryId: string;
  name: string;
  latitude: number;
  longitude: number;
  status: ActivationStatus;
}

export interface CorridorRow {
  id: string;
  countryId: string;
  status: ActivationStatus;
  displayOrder: number;
  maxFareXof: number | null;
  originCity: { id: string; name: string; status: ActivationStatus };
  destinationCity: { id: string; name: string; status: ActivationStatus };
}

export type SettingOrigin = 'country' | 'global' | 'default';

export interface CountrySettingRow {
  key: string;
  value: unknown;
  updatedAt: string;
  /** Toujours `country` pour les réglages propres au pays ; `default` = valeur par défaut du serveur (`null` hors des six clés). */
  origin?: SettingOrigin;
  default?: unknown;
}

/** Réponse de `GET /admin/countries/:id/settings/effective`. */
export interface EffectiveSettings {
  countryId: string;
  effective: Record<string, { value: unknown; default: unknown; origin: SettingOrigin }>;
}

export interface DocumentPolicyBody {
  driver: string[];
  vehicle: string[];
  expiryRequired: string[];
}

/** Réponse de `POST …/document-requirements/preview`. */
export interface BlockedPreview {
  blockedDrivers: number;
  blockedVehicles: number;
}

export interface DocumentRequirements {
  version: number;
  driver: string[];
  vehicle: string[];
  expiryRequired: string[];
}

export interface CommissionVersion {
  id: string;
  version: number;
  mode: 'PERCENT' | 'FIXED';
  value: number;
  chargedTo: 'DRIVER' | 'PASSENGER';
  effectiveFrom: string;
  createdBy: string | null;
  reason: string | null;
  createdAt: string;
}

export interface CancellationVersion {
  id: string;
  version: number;
  tiers: { minHours: number; penaltyPct: number }[];
  effectiveFrom: string;
  createdBy: string | null;
  reason: string | null;
  createdAt: string;
}
