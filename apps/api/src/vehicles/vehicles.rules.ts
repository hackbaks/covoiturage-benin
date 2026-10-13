import { DocumentType, VehicleVerification } from '@prisma/client';

export const VEHICLE_PHOTO_MAX = 5;
export const VEHICLE_PHOTO_TYPES = ['image/jpeg', 'image/png'] as const;
export const VEHICLE_PHOTO_EXTENSIONS: Readonly<Record<string, string>> = { 'image/jpeg': 'jpg', 'image/png': 'png' };
/** Durée de validité des liens de lecture des photos (secondes). */
export const VEHICLE_LINK_TTL_SECONDS = 300;

/** Justificatifs rattachables à un véhicule (carte grise, assurance, contrôle technique, autre). */
export const VEHICLE_DOCUMENT_TYPES: readonly DocumentType[] = [
  DocumentType.VEHICLE_REGISTRATION,
  DocumentType.INSURANCE,
  DocumentType.TECHNICAL_INSPECTION,
  DocumentType.OTHER,
];

/** Plaque normalisée : majuscules, séparateurs unifiés. C'est la forme stockée et comparée. */
export function normalizePlate(plate: string): string {
  return plate.replace(/[\s-]+/g, ' ').trim().toUpperCase();
}

export const vehiclePhotoPrefix = (userId: string, vehicleId: string): string => `vehicles/${userId}/${vehicleId}/`;

export interface VehicleSnapshot {
  plate: string;
  brand: string;
  model: string;
  color: string;
  seats: number;
  active: boolean;
  verification: VehicleVerification;
}

export interface VehiclePatch {
  plate?: string;
  brand?: string;
  model?: string;
  color?: string;
  seats?: number;
  active?: boolean;
}

export interface VehiclePlan {
  /** Champs réellement modifiés (valeur avant / après), pour la piste d'audit. */
  changes: Record<string, { from: unknown; to: unknown }>;
  data: Record<string, unknown>;
  plateChanged: boolean;
  /** Une modification d'identité du véhicule (marque, modèle, couleur, plaque) impose une nouvelle vérification. */
  resetsVerification: boolean;
  /** Erreur de règle métier (message en français), ou null. */
  error: string | null;
}

/**
 * Règles de modification d'un véhicule :
 * - la plaque est immuable une fois le véhicule vérifié (il faut en créer un nouveau) ;
 * - marque, modèle ou couleur modifiés sur un véhicule vérifié (ou refusé) le remettent en attente de vérification.
 * Fonction pure : seuls les champs réellement différents sont retenus.
 */
export function planVehicleUpdate(current: VehicleSnapshot, patch: VehiclePatch): VehiclePlan {
  const next: VehiclePatch = { ...patch, ...(patch.plate !== undefined ? { plate: normalizePlate(patch.plate) } : {}) };
  const changes: VehiclePlan['changes'] = {};
  const data: Record<string, unknown> = {};
  for (const key of ['plate', 'brand', 'model', 'color', 'seats', 'active'] as const) {
    const value = next[key];
    if (value !== undefined && value !== current[key]) {
      changes[key] = { from: current[key], to: value };
      data[key] = value;
    }
  }

  const plateChanged = 'plate' in changes;
  if (plateChanged && current.verification === VehicleVerification.VERIFIED) {
    return { changes, data, plateChanged, resetsVerification: false, error: 'La plaque d’un véhicule vérifié ne peut pas être modifiée : enregistrez un nouveau véhicule' };
  }

  const identityChanged = ['plate', 'brand', 'model', 'color'].some((k) => k in changes);
  const resetsVerification = identityChanged && current.verification !== VehicleVerification.PENDING;
  return { changes, data, plateChanged, resetsVerification, error: null };
}
