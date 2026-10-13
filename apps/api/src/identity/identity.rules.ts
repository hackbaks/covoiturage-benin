import { DocumentType, IdentityStatus } from '@prisma/client';

/** Pièces acceptées pour la vérification d'identité (carte nationale, passeport, autre pièce officielle). */
export const IDENTITY_DOCUMENT_TYPES = [DocumentType.ID_CARD, DocumentType.PASSPORT, DocumentType.OTHER] as const;

export const IDENTITY_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export const IDENTITY_EXTENSIONS: Readonly<Record<string, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'application/pdf': 'pdf',
};

/** Durée de validité des liens de lecture d'un document d'identité (secondes) : volontairement très courte. */
export const IDENTITY_LINK_TTL_SECONDS = 60;

/** Préfixe de stockage réservé à un utilisateur : une clé hors de ce préfixe ne peut pas être rattachée. */
export const identityKeyPrefix = (userId: string): string => `identity/${userId}/`;

/** Motif de refus d'un nouveau dossier selon le statut courant, ou null si le dépôt est possible. */
export function submissionBlocker(status: IdentityStatus): string | null {
  if (status === IdentityStatus.PENDING) return 'Un dossier est déjà en cours de vérification';
  if (status === IdentityStatus.VERIFIED) return 'Votre identité est déjà vérifiée';
  return null;
}

export interface OwnerIdentityView {
  status: IdentityStatus;
  verified: boolean;
  verifiedAt: Date | null;
  rejectionReason: string | null;
  submittedAt: Date | null;
}

/** Vue publique : uniquement le badge. */
export const publicIdentityView = (status: IdentityStatus): { verified: boolean } => ({
  verified: status === IdentityStatus.VERIFIED,
});
