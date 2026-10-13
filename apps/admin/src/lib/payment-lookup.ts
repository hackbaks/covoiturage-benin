import { redirect } from 'next/navigation';
import { isUuid } from './file-proxy';

/** Saisie d'un identifiant de paiement : ouvre la fiche si l'identifiant est valide, sinon ignore (jamais d'erreur serveur). */
export function paymentHref(id: string | undefined): string | null {
  return isUuid(id) ? `/finance/payments/${id}` : null;
}

export function redirectIfPaymentId(id: string | undefined): void {
  const href = paymentHref(id);
  if (href) redirect(href);
}
