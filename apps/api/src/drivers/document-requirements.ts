import { DocumentType, VerificationStatus } from '@prisma/client';

/**
 * Pièces exigées pour publier (cahier des charges 3.2 et 3.3), configurables par pays (réglage `drivers.documents`).
 * - `driver` : pièces personnelles du conducteur ;
 * - `vehicle` : pièces que chaque véhicule utilisé pour publier doit avoir ;
 * - `expiryRequired` : pièces dont la date d'expiration est obligatoire (une assurance sans échéance ne prouve rien).
 * `version` identifie la politique : elle est enregistrée à l'approbation d'un conducteur.
 */
export interface DocumentRequirements {
  version: number;
  driver: DocumentType[];
  vehicle: DocumentType[];
  expiryRequired: DocumentType[];
}

export const DEFAULT_DOCUMENT_REQUIREMENTS: DocumentRequirements = {
  version: 1,
  driver: [DocumentType.ID_CARD, DocumentType.DRIVING_LICENSE],
  vehicle: [DocumentType.VEHICLE_REGISTRATION, DocumentType.INSURANCE],
  expiryRequired: [DocumentType.INSURANCE],
};

/** Types admissibles dans chaque liste (le véhicule : ceux qui se rattachent à un véhicule). */
export const DRIVER_REQUIREMENT_TYPES: readonly DocumentType[] = [DocumentType.ID_CARD, DocumentType.DRIVING_LICENSE, DocumentType.PASSPORT, DocumentType.OTHER];
export const VEHICLE_REQUIREMENT_TYPES: readonly DocumentType[] = [DocumentType.VEHICLE_REGISTRATION, DocumentType.INSURANCE, DocumentType.TECHNICAL_INSPECTION, DocumentType.OTHER];

const LABELS: Record<DocumentType, string> = {
  ID_CARD: "pièce d'identité",
  DRIVING_LICENSE: 'permis de conduire',
  VEHICLE_REGISTRATION: 'carte grise',
  INSURANCE: "attestation d'assurance",
  PASSPORT: 'passeport',
  TECHNICAL_INSPECTION: 'contrôle technique',
  OTHER: 'autre pièce',
};
export const documentLabel = (type: DocumentType): string => LABELS[type] ?? type;

export interface RequirementDoc {
  type: DocumentType;
  expiresAt: Date | null;
  status: VerificationStatus;
  vehicleId?: string | null;
}

/**
 * Raisons (français) pour lesquelles un véhicule ne peut pas servir à publier, ou liste vide.
 * Chaque pièce exigée doit être rattachée à CE véhicule, vérifiée (examinée par un agent), non refusée, non expirée,
 * et datée si la politique l'exige. Plusieurs pièces du même type : la meilleure compte (un renouvellement remplace l'ancienne).
 */
export function vehicleDocumentIssues(
  vehicle: { id: string; plate: string },
  documents: readonly RequirementDoc[],
  req: DocumentRequirements,
  now: Date = new Date(),
): string[] {
  const issues: string[] = [];
  const mine = documents.filter((d) => d.vehicleId === vehicle.id);
  for (const type of req.vehicle) {
    const label = `${documentLabel(type)} (${type})`;
    const ofType = mine.filter((d) => d.type === type);
    if (!ofType.length) {
      issues.push(`Véhicule ${vehicle.plate} : ${label} manquante`);
      continue;
    }
    const usable = ofType.filter((d) => d.status !== VerificationStatus.REJECTED);
    if (!usable.length) {
      issues.push(`Véhicule ${vehicle.plate} : ${label} refusée, à remplacer`);
      continue;
    }
    const notExpired = usable.filter((d) => !d.expiresAt || d.expiresAt > now);
    if (!notExpired.length) {
      issues.push(`Véhicule ${vehicle.plate} : ${label} expirée`);
      continue;
    }
    const dated = notExpired.filter((d) => d.expiresAt || !req.expiryRequired.includes(type));
    if (!dated.length) {
      issues.push(`Véhicule ${vehicle.plate} : ${label} sans date d'expiration`);
      continue;
    }
    if (!dated.some((d) => d.status === VerificationStatus.VERIFIED)) {
      issues.push(`Véhicule ${vehicle.plate} : ${label} en attente de vérification`);
    }
  }
  return issues;
}
