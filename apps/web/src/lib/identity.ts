import type { IdentityStatus, IdentityStatusView } from './api-types';

export type IdentityDoc = 'ID_CARD' | 'PASSPORT' | 'OTHER';
export const IDENTITY_DOCS: { value: IdentityDoc; label: string }[] = [
  { value: 'ID_CARD', label: 'Carte nationale' },
  { value: 'PASSPORT', label: 'Passeport' },
  { value: 'OTHER', label: 'Autre pièce officielle' },
];

/** Le propriétaire reçoit le statut détaillé ; la réponse « publique » ne contient que `verified`. */
export const isOwnerView = (v: IdentityStatusView | { verified: boolean }): v is IdentityStatusView => 'status' in v;

export const statusOf = (v: IdentityStatusView | { verified: boolean }): IdentityStatus => (isOwnerView(v) ? v.status : v.verified ? 'VERIFIED' : 'NONE');
