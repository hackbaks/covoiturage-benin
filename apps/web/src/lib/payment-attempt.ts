import { IDEMPOTENCY_PATTERN, startAttempt, type Attempt } from './payment';

/**
 * Tentative de paiement en cours, gardée dans l'onglet (sessionStorage), une par réservation.
 *
 * Pourquoi : sur le web la page peut être rechargée, ou le navigateur tué par le système, pendant un paiement dont la réponse
 * n'est jamais arrivée. Sans mémoire, la relance générerait une NOUVELLE clé d'idempotence et pourrait débiter deux fois. Avec la
 * même clé, le serveur renvoie le résultat de la première tentative sans débiter à nouveau. (Le serveur n'autorise de toute façon
 * qu'un paiement actif par réservation : c'est une seconde barrière, pas la seule.)
 */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const keyFor = (bookingId: string) => `cb_pay_attempt_${bookingId}`;

export function loadAttempt(store: Store | undefined, bookingId: string): Attempt {
  try {
    const saved = store?.getItem(keyFor(bookingId));
    if (saved && IDEMPOTENCY_PATTERN.test(saved)) return { key: saved };
  } catch {
    /* stockage indisponible (navigation privée) : on repart d'une clé neuve */
  }
  const fresh = startAttempt();
  saveAttempt(store, bookingId, fresh);
  return fresh;
}

export function saveAttempt(store: Store | undefined, bookingId: string, attempt: Attempt): void {
  try {
    store?.setItem(keyFor(bookingId), attempt.key);
  } catch {
    /* ignoré */
  }
}

/** À appeler une fois le paiement réglé (confirmé ou remboursé) : la prochaine tentative repart d'une clé neuve. */
export function clearAttempt(store: Store | undefined, bookingId: string): void {
  try {
    store?.removeItem(keyFor(bookingId));
  } catch {
    /* ignoré */
  }
}
