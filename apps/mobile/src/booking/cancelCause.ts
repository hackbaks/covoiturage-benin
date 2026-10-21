import type { CancelCause } from '../api/stage8-passenger-b';

/** La cause est-elle une suspension du compte du conducteur (suspension décidée ou pièce expirée) ? */
export const isSuspensionCause = (c: CancelCause | null | undefined): boolean => c === 'DRIVER_SUSPENDED' || c === 'DOCUMENT_EXPIRED';

/** Valeurs connues de l'API ; toute autre valeur est traitée comme « inconnue » (message neutre). */
export function parseCancelCause(v: unknown): CancelCause | null {
  return v === 'DRIVER_SUSPENDED' || v === 'DOCUMENT_EXPIRED' || v === 'ADMIN' || v === 'DRIVER' ? v : null;
}

/**
 * Message neutre sur l'origine de l'annulation. Une suspension ne désigne pas de faute : on dit seulement que le compte du
 * conducteur est suspendu (le détail, pièce expirée comprise, ne regarde que le conducteur).
 */
export function cancelCauseMessage(cause: CancelCause | null | undefined): string {
  switch (cause) {
    case 'DRIVER_SUSPENDED':
    case 'DOCUMENT_EXPIRED':
      return 'Le compte du conducteur est suspendu : ce trajet ne peut plus avoir lieu.';
    case 'ADMIN':
      return 'Ce trajet a été annulé par l’équipe de la plateforme.';
    default:
      return 'Le conducteur a annulé ce trajet.';
  }
}

/** Ce que devient le passager : remplacement en cours de recherche / proposé, ou remboursement (montant si connu). */
export function cancelFollowUp(opts: { refundXof: number | null; refundDone: boolean }, formatAmount: (xof: number) => string): string {
  if (opts.refundDone && opts.refundXof !== null) return `Remboursement effectué : ${formatAmount(opts.refundXof)}.`;
  if (opts.refundXof !== null) return `Remboursement possible : ${formatAmount(opts.refundXof)}.`;
  return '';
}
