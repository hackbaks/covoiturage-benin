import { DocumentType, VerificationStatus } from '@prisma/client';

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
export function evaluateEligibility(input: EligibilityInput, now: Date = new Date()): Eligibility {
  const reasons: string[] = [];
  if (input.suspended) reasons.push('Compte conducteur suspendu');
  if (input.verificationStatus !== VerificationStatus.VERIFIED) reasons.push('Dossier non vérifié');
  if (input.vehicleCount < 1) reasons.push('Aucun véhicule enregistré');

  for (const type of REQUIRED_DOCUMENT_TYPES) {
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
