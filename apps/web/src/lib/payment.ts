/*
 * Copie de apps/mobile/src/lib/payment.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
import type { PaymentMethod, PaymentOutcome, PaymentRecord } from './api-types';

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'MTN_MOMO', label: 'MTN Mobile Money' },
  { value: 'MOOV_MONEY', label: 'Moov Money' },
  { value: 'ORANGE_MONEY', label: 'Orange Money' },
];

export const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;

/** Motif accepté par l'API pour `Idempotency-Key` : 8 à 128 caractères, lettres, chiffres et _ : . - */
export const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9_:.-]{8,128}$/;

function randomHex(bytes: number): string {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  const arr = new Uint8Array(bytes);
  if (c?.getRandomValues) c.getRandomValues(arr);
  else for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Nouvelle clé d'idempotence : à générer UNE fois par tentative de paiement. */
export function newIdempotencyKey(): string {
  return `pay-${Date.now().toString(36)}-${randomHex(8)}`;
}

/** Numéro Mobile Money : l'API accepte 8 à 20 caractères parmi chiffres, espaces, points, tirets, « + » initial. */
export function isValidPayPhone(phone: string): boolean {
  return /^\+?[0-9 .-]{8,20}$/.test(phone.trim());
}

/**
 * Tentative de paiement : la clé reste la même pour toute relance après une coupure réseau (le serveur renvoie alors le
 * même résultat sans débiter deux fois). Seul un ÉCHEC définitif confirmé par le serveur impose une NOUVELLE clé.
 */
export interface Attempt {
  key: string;
}

export const startAttempt = (): Attempt => ({ key: newIdempotencyKey() });

/** Après la réponse du serveur : un échec définitif ouvre une nouvelle tentative (nouvelle clé), sinon on garde la clé. */
export function attemptAfter(current: Attempt, outcome: PaymentOutcome | null): Attempt {
  return outcome?.status === 'FAILED' ? startAttempt() : current;
}

/** « waiting » : le client n'a pas encore confirmé sur son téléphone ; rien n'est tranché (ni débité, ni échoué), le paiement se règle tout seul. */
export type PaymentView = 'idle' | 'waiting' | 'confirmed' | 'failed' | 'refunded';

export function viewOf(outcome: PaymentOutcome | null): PaymentView {
  if (!outcome) return 'idle';
  if (outcome.status === 'PENDING') return 'waiting';
  if (outcome.status === 'HELD') return outcome.bookingStatus === 'PENDING' || outcome.bookingStatus === 'ACCEPTED' ? 'confirmed' : 'failed';
  return outcome.status === 'FAILED' ? 'failed' : 'refunded';
}

/** Intervalle de relecture d'un paiement en attente de confirmation (GET /payments/:id n'est pas limité comme le paiement lui-même). */
export const PENDING_POLL_MS = 4000;

/**
 * Suivi d'un paiement en attente : le paiement relu auprès du serveur devient un résultat de même forme que celui de
 * `POST /payments/process`. Les états « fonds remboursés ou libérés » sont des paiements qui ont été confirmés puis réglés ensuite.
 */
export function outcomeFromPayment(p: PaymentRecord): PaymentOutcome {
  const settled = ['HELD', 'RELEASED', 'DISPUTED'];
  return {
    paymentId: p.id,
    bookingId: p.bookingId,
    status: p.status === 'PENDING' ? 'PENDING' : p.status === 'FAILED' ? 'FAILED' : settled.includes(p.status) ? 'HELD' : 'REFUNDED',
    bookingStatus: p.booking?.status ?? 'AWAITING_PAYMENT',
    amounts: { subtotalXof: p.subtotalXof, commissionXof: p.commissionXof, passengerPaysXof: p.passengerPaysXof, driverNetXof: p.driverNetXof },
    method: p.method,
    payerPhoneMasked: p.payerPhoneMasked,
    failureReason: p.failureReason,
  };
}
