import { VerificationStatus } from '@prisma/client';

/**
 * Statuts du conducteur du cahier des charges (3.2 et 5.5) : brouillon, en examen, approuvé, refusé, suspendu, expiré.
 * Le statut est CALCULÉ à partir de l'état stocké (`verificationStatus`, `suspended`, `suspendedFor`, pièces) : il n'y a
 * qu'une source de vérité, et le statut ne peut donc jamais diverger de ce qui autorise réellement la publication.
 */
export type DriverStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'EXPIRED';

export const DRIVER_STATUSES: readonly DriverStatus[] = ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED', 'EXPIRED'];

export interface DriverStatusInput {
  verificationStatus: VerificationStatus;
  suspended: boolean;
  suspendedFor?: 'ADMIN' | 'DOCUMENT_EXPIRED' | null;
  /** Nombre de pièces personnelles déposées (hors justificatifs de véhicule). */
  personalDocumentCount: number;
}

export interface DriverStatusView {
  status: DriverStatus;
  /** L'agent de vérification a demandé des compléments : le dossier reste « en examen » côté candidat. */
  complementsRequested: boolean;
}

export function driverStatusOf(d: DriverStatusInput): DriverStatusView {
  const complementsRequested = d.verificationStatus === VerificationStatus.TO_COMPLETE;
  if (d.suspended) return { status: d.suspendedFor === 'DOCUMENT_EXPIRED' ? 'EXPIRED' : 'SUSPENDED', complementsRequested };
  switch (d.verificationStatus) {
    case VerificationStatus.VERIFIED:
      return { status: 'APPROVED', complementsRequested };
    case VerificationStatus.REJECTED:
      return { status: 'REJECTED', complementsRequested };
    case VerificationStatus.SUBMITTED:
      return { status: d.personalDocumentCount === 0 ? 'DRAFT' : 'PENDING_REVIEW', complementsRequested };
    default: // UNDER_REVIEW, TO_COMPLETE
      return { status: 'PENDING_REVIEW', complementsRequested };
  }
}
