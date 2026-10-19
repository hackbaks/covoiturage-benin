import { createHash, timingSafeEqual } from 'crypto';

/** Durée de validité du code, délai minimal entre deux envois et nombre d'essais : bornent l'usage du canal comme relais. */
export const EMAIL_CODE_TTL_MS = 15 * 60_000;
export const EMAIL_CODE_RESEND_MS = 60_000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** Condensé de l'adresse (normalisée) : la base ne garde jamais l'adresse de confirmation en clair. */
export const hashEmail = (email: string) => sha256(`email:${email.trim().toLowerCase()}`);
export const hashCode = (userId: string, code: string) => sha256(`code:${userId}:${code}`);

export function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** L'adresse actuelle de la personne est-elle celle qui a été confirmée ? (Changer d'adresse annule la confirmation.) */
export function isEmailConfirmed(row: { emailHash: string; verifiedAt: Date | null } | null | undefined, email: string | null | undefined): boolean {
  return !!row?.verifiedAt && !!email && sameHash(row.emailHash, hashEmail(email));
}
