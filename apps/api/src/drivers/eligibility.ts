import { DocumentType, VerificationStatus } from '@prisma/client';
import { DocumentRequirements, RequirementDoc, vehicleDocumentIssues } from './document-requirements';

/** Pièces obligatoires pour qu'un conducteur puisse publier un trajet. */
export const REQUIRED_DOCUMENT_TYPES: DocumentType[] = [DocumentType.ID_CARD, DocumentType.DRIVING_LICENSE];

export interface EligibilityInput {
  verificationStatus: VerificationStatus;
  suspended: boolean;
  vehicleCount: number;
  documents: { type: DocumentType; expiresAt: Date | null; status: VerificationStatus }[];
}

export interface Eligibility {
  eligible: boolean;
  reasons: string[];
}

/**
 * Règle produit : un conducteur peut publier uniquement s'il est vérifié, non suspendu,
 * possède un véhicule et des pièces obligatoires valides (non expirées, non refusées).
 * Fonction pure : facile à tester et réutilisée par la publication de trajets.
 */
export function evaluateEligibility(input: EligibilityInput, now: Date = new Date(), requiredTypes: readonly DocumentType[] = REQUIRED_DOCUMENT_TYPES): Eligibility {
  const reasons: string[] = [];
  if (input.suspended) reasons.push('Compte conducteur suspendu');
  if (input.verificationStatus !== VerificationStatus.VERIFIED) reasons.push('Dossier non vérifié');
  if (input.vehicleCount < 1) reasons.push('Aucun véhicule enregistré');

  for (const type of requiredTypes) {
    const valid = input.documents.some(
      (d) => d.type === type && d.status !== VerificationStatus.REJECTED && (!d.expiresAt || d.expiresAt > now),
    );
    if (!valid) reasons.push(`Pièce manquante ou expirée : ${type}`);
  }
  return { eligible: reasons.length === 0, reasons };
}

export interface UsableVehicle {
  active: boolean;
  verification: 'PENDING' | 'VERIFIED' | 'REJECTED';
}

/**
 * Un véhicule désactivé ne peut jamais servir à publier ; avec le paramètre `vehicles.requireVerified`,
 * seul un véhicule vérifié le peut. Renvoie le motif de refus (français) ou null.
 */
export function vehicleUsabilityIssue(vehicle: UsableVehicle, requireVerified: boolean): string | null {
  if (!vehicle.active) return "Ce véhicule est désactivé (il n'est pas actif) : réactivez-le pour publier un trajet";
  if (requireVerified && vehicle.verification !== 'VERIFIED') return 'Ce véhicule doit être vérifié avant de publier un trajet';
  return null;
}


export interface VehicleEligibility {
  vehicleId: string;
  plate: string;
  /** Toutes les pièces exigées sont en règle pour ce véhicule. */
  publishable: boolean;
  reasons: string[];
}

/**
 * Pièces en règle, véhicule par véhicule (carte grise, assurance…). Fonction pure. Les véhicules désactivés sont ignorés ici :
 * ils restent refusés à la publication par `vehicleUsabilityIssue`, avec leur propre message.
 */
export function evaluateVehicles(
  vehicles: readonly { id: string; plate: string; active: boolean }[],
  documents: readonly RequirementDoc[],
  req: DocumentRequirements,
  now: Date = new Date(),
): VehicleEligibility[] {
  return vehicles
    .filter((v) => v.active)
    .map((v) => {
      const reasons = vehicleDocumentIssues(v, documents, req, now);
      return { vehicleId: v.id, plate: v.plate, publishable: reasons.length === 0, reasons };
    });
}

/**
 * Ajoute les véhicules à l'éligibilité du conducteur : il faut au moins un véhicule en règle. Sinon les raisons de chaque
 * véhicule s'ajoutent à celles du conducteur. Un véhicule en défaut ne bloque pas un conducteur qui en a un autre en règle.
 */
export function withVehicles(base: Eligibility, vehicles: readonly VehicleEligibility[]): Eligibility & { vehicles: VehicleEligibility[] } {
  const list = [...vehicles];
  if (list.length === 0 || list.some((v) => v.publishable)) return { ...base, vehicles: list };
  return { eligible: false, reasons: [...base.reasons, ...list.flatMap((v) => v.reasons)], vehicles: list };
}
