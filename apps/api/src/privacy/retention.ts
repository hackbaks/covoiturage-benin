const DAY = 86_400_000;

/** Durées de conservation (jours) : voir docs/gestion/03-protection-des-donnees.md. À valider avec l'avocat et l'APDP. */
export const RETENTION_DAYS = {
  otp: 1,
  session: 30,
  search: 90,
  notification: 90,
  tripLocation: 1,
  tripShare: 7,
  message: 365,
  emergencyHandled: 365,
  report: 730,
  audit: 730,
  rejectedDocument: 90,
} as const;

export type RetentionKey = keyof typeof RETENTION_DAYS;

/** Date limite : tout ce qui est antérieur peut être purgé. */
export function cutoff(key: RetentionKey, now: Date): Date {
  return new Date(now.getTime() - RETENTION_DAYS[key] * DAY);
}
