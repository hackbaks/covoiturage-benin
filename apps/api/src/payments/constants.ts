/** Une réservation en attente de paiement expire sans rien prélever au bout de ce délai. */
export const PAYMENT_WINDOW_MS = 15 * 60_000;
/** Un paiement resté « en cours » plus longtemps est considéré comme échoué (connexion perdue côté serveur). */
export const STALE_PENDING_PAYMENT_MS = 10 * 60_000;
/** Nombre maximal de tentatives d'un remboursement ou d'un reversement avant abandon (reprise manuelle). */
export const MAX_SETTLEMENT_ATTEMPTS = 6;
/** Bail pendant lequel un remboursement ou un reversement réservé n'est repris par personne d'autre. */
export const SETTLEMENT_LEASE_SECONDS = 120;
/** Délai de reprise après échec : croît avec le nombre de tentatives, plafonné à 30 minutes. */
export const settlementRetryDelayMs = (attempts: number) => Math.min(attempts * 60_000, 30 * 60_000);

export const PAYMENT_METHODS = ['MTN_MOMO', 'MOOV_MONEY', 'ORANGE_MONEY'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Un paiement « en cours » n'est interrogé chez l'opérateur qu'après ce délai (laisse finir l'appel de débit en cours). */
export const RECONCILE_MIN_AGE_MS = 90_000;
/** Au-delà, un paiement que l'opérateur dit toujours « en attente » est signalé à la finance (jamais échoué d'office). */
export const STUCK_PENDING_PAYMENT_MS = 2 * 3_600_000;
