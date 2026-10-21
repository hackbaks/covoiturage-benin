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

/** Trajets annulés par la suspension en cours (`cancelledTrips` de `GET /drivers/me`). */
export interface SuspensionCancelledTrips {
  count: number;
  refundedPassengers: number;
  refundedXof: number;
}

/** Cause d'annulation d'un trajet (`Trip.cancelReason`). */
export type TripCancelReason = 'DRIVER' | 'DRIVER_SUSPENDED' | 'DOCUMENT_EXPIRED' | 'ADMIN';

/** `GET /drivers/me` : seuls les champs utilisés par les écrans véhicules et suspension sont déclarés. */
export interface DriverForVehicles {
  userId: string;
  status: DriverStatus;
  suspended: boolean;
  suspendedFor: DriverSuspensionCause | null;
  /** Seulement si le compte est suspendu : depuis quand, motif saisi par l'équipe (peut être vide), bilan des trajets annulés. */
  suspendedAt?: string | null;
  suspensionReason?: string | null;
  cancelledTrips?: SuspensionCancelledTrips;
  requiredDocuments?: DocumentRequirementsView;
  documents: DriverDocumentView[];
  vehicles: Vehicle[];
  eligibility: { eligible: boolean; reasons: string[]; vehicles?: VehicleEligibilityView[] };
}

export const getDriverForVehicles = () => data<DriverForVehicles>(h().get('/drivers/me'));

/** Trajet annulé de la liste du conducteur : cause, date d'annulation et remboursements (0 si aucun) renvoyés par l'API. */
export type CancelledTripItem = DriverTripItem & {
  vehicleId?: string;
  cancelReason?: TripCancelReason | null;
  cancelledAt?: string | null;
  refundedPassengers?: number;
  refundedXof?: number;
};

/** Trajets annulés par un blocage du compte (suspension par l'équipe ou pièce expirée), et non par le conducteur. */
export const isSuspensionCancellation = (t: Pick<CancelledTripItem, 'cancelReason'>): boolean =>
  t.cancelReason === 'DRIVER_SUSPENDED' || t.cancelReason === 'DOCUMENT_EXPIRED';

const PAGE = 50;

/** Causes d'annulation dues à un blocage du compte : filtre serveur `cancelReason` (valeurs séparées par des virgules). */
export const SUSPENSION_CANCEL_REASONS = 'DRIVER_SUSPENDED,DOCUMENT_EXPIRED';

/** Trajets du conducteur au statut « annulé » (`GET /trips?status=CANCELLED`), filtrables par cause (`cancelReason`). Une page. */
export const listCancelledTrips = (skip = 0, cancelReason?: string) =>
  data<Page<CancelledTripItem>>(h().get('/trips', { params: { status: 'CANCELLED', take: PAGE, skip, ...(cancelReason ? { cancelReason } : {}) } }));

/** Trajets annulés par blocage du compte : le serveur filtre sur la cause, on pagine jusqu'au total. */
export async function listSuspensionCancelledTrips(): Promise<CancelledTripItem[]> {
  const out: CancelledTripItem[] = [];
  for (;;) {
    const page = await listCancelledTrips(out.length, SUSPENSION_CANCEL_REASONS);
    out.push(...page.items);
    if (page.items.length === 0 || out.length >= page.total) break;
  }
  return out;
}

/** Clé de cache du profil conducteur pour ces écrans : sous `['driver']`, donc invalidée avec les autres écrans conducteur. */
export const DRIVER_VEHICLES_KEY = ['driver', 'vehicles-view'] as const;
