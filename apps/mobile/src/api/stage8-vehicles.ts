/** Étape 8 — contrats API ajoutés pour les écrans véhicules et compte suspendu (B5, B6, B10, B11). */
import type { AxiosInstance } from 'axios';
import type { DriverStatus } from '../lib/driver-status';
import { apiClient } from './instance';
import type { DocumentType, DriverTripItem, Page, Vehicle, VerificationStatus } from './types';

const h = (): AxiosInstance => apiClient().http;
const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

/** Pièce du dossier telle que `GET /drivers/me` la renvoie (la clé de stockage n'est jamais exposée). `vehicleId` vide : pièce personnelle. */
export interface DriverDocumentView {
  id: string;
  type: DocumentType;
  status: VerificationStatus;
  expiresAt: string | null;
  reviewNote: string | null;
  createdAt?: string;
  vehicleId: string | null;
}

/** Politique de pièces du pays (`requiredDocuments`) : ce que chaque véhicule doit avoir, et les pièces à échéance obligatoire. */
export interface DocumentRequirementsView {
  version: number;
  driver: DocumentType[];
  vehicle: DocumentType[];
  expiryRequired: DocumentType[];
}

/** Éligibilité d'un véhicule actif à la publication (`eligibility.vehicles[]`). Les raisons sont des phrases françaises. */
export interface VehicleEligibilityView {
  vehicleId: string;
  plate: string;
  publishable: boolean;
  reasons: string[];
}

export type DriverSuspensionCause = 'ADMIN' | 'DOCUMENT_EXPIRED';

/** `GET /drivers/me` : seuls les champs utilisés par les écrans véhicules et suspension sont déclarés. */
export interface DriverForVehicles {
  userId: string;
  status: DriverStatus;
  suspended: boolean;
  suspendedFor: DriverSuspensionCause | null;
  requiredDocuments?: DocumentRequirementsView;
  documents: DriverDocumentView[];
  vehicles: Vehicle[];
  eligibility: { eligible: boolean; reasons: string[]; vehicles?: VehicleEligibilityView[] };
}

export const getDriverForVehicles = () => data<DriverForVehicles>(h().get('/drivers/me'));

/** Trajet annulé de la liste du conducteur : la ligne du trajet. L'API n'indique ni la cause de l'annulation ni les remboursements. */
export type CancelledTripItem = DriverTripItem & { vehicleId?: string };

/** Trajets du conducteur au statut « annulé » (`GET /trips?status=CANCELLED`). */
export const listCancelledTrips = () => data<Page<CancelledTripItem>>(h().get('/trips', { params: { status: 'CANCELLED', take: 50 } }));

/** Clé de cache du profil conducteur pour ces écrans : sous `['driver']`, donc invalidée avec les autres écrans conducteur. */
export const DRIVER_VEHICLES_KEY = ['driver', 'vehicles-view'] as const;
