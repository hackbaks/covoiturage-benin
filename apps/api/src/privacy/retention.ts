const DAY = 86_400_000;

/** Durées de conservation (jours) : voir docs/gestion/03-protection-des-donnees.md. À valider avec l'avocat et l'APDP. */
export const RETENTION_DAYS = {
  otp: 1,
  session: 30,
  search: 90,
  notification: 90,
  /** Centre de notifications : historique de 30 jours (spécification 11.3). */
  inAppNotification: 30,
  tripLocation: 1,
  tripShare: 7,
  message: 365,
  emergencyHandled: 365,
  report: 730,
  rejectedDocument: 90,
} as const;

/** Délai par défaut avant la purge d'un document d'identité rejeté (jours) ; surchargé par le paramètre `identity.rejectedPurgeDays`. */
export const IDENTITY_REJECTED_PURGE_DAYS = 30;

export type RetentionKey = keyof typeof RETENTION_DAYS;

/** Date de purge d'un document d'identité rejeté ; un délai invalide retombe sur la valeur par défaut. */
export function purgeDate(now: Date, days: number): Date {
  const safe = Number.isFinite(days) && days >= 1 ? Math.floor(days) : IDENTITY_REJECTED_PURGE_DAYS;
  return new Date(now.getTime() + safe * DAY);
}

/** Date limite : tout ce qui est antérieur peut être purgé. */
export function cutoff(key: RetentionKey, now: Date): Date {
  return new Date(now.getTime() - RETENTION_DAYS[key] * DAY);
}
