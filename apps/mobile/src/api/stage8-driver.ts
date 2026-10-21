/** Étape 8 — contrats API du dossier conducteur (écrans B1 à B4 et B12). Types et routes uniquement : aucun écran ici. */
import type { AxiosInstance } from 'axios';
import type { DriverStatus } from '../lib/driver-status';
import { apiClient } from './instance';
import type { DocumentType, Vehicle, VerificationStatus } from './types';

const h = (): AxiosInstance => apiClient().http;

/** Pièce du dossier telle que `GET /drivers/me` la renvoie (la clé de stockage n'est jamais exposée). `vehicleId` rattache une pièce à un véhicule. */
export interface DriverDocumentV2 {
  id: string;
  type: DocumentType;
  status: VerificationStatus;
  expiresAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  vehicleId: string | null;
}

/** Pièces exigées dans le pays du conducteur (réglage `drivers.documents`). */
export interface RequiredDocuments {
  version: number;
  /** Pièces personnelles. */
  driver: DocumentType[];
  /** Pièces que chaque véhicule utilisé pour publier doit avoir. */
  vehicle: DocumentType[];
  /** Pièces dont la date d'expiration est obligatoire. */
  expiryRequired: DocumentType[];
}

export interface VehicleEligibilityV2 {
  vehicleId: string;
  plate: string;
  publishable: boolean;
  reasons: string[];
}

/** `GET /drivers/me` complet : redéclare `DriverProfile` avec le statut calculé, les pièces exigées et l'éligibilité par véhicule. */
export interface DriverProfileV2 {
  userId: string;
  verificationStatus: VerificationStatus;
  rejectionReason: string | null;
  suspended: boolean;
  status: DriverStatus;
  /** L'agent a demandé un complément : le dossier reste « en examen » côté API. */
  complementsRequested: boolean;
  requiredDocuments: RequiredDocuments;
  documents: DriverDocumentV2[];
  vehicles: Vehicle[];
  eligibility: { eligible: boolean; reasons: string[]; vehicles: VehicleEligibilityV2[] };
}

export const getDriverV2 = () => h().get<DriverProfileV2>('/drivers/me').then((r) => r.data);

/** `GET /drivers/requirements` : pièces exigées dans le pays de l'utilisateur, avant toute candidature. */
export const getDriverRequirements = () => h().get<RequiredDocuments>('/drivers/requirements').then((r) => r.data);
