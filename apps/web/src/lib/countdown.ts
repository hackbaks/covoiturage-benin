/*
 * Copie de apps/mobile/src/lib/countdown.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
/** Millisecondes restantes avant `expiresAt` (0 une fois dépassé, null sans échéance). */
export function remainingMs(expiresAt: string | Date | null | undefined, now: Date = new Date()): number | null {
  if (!expiresAt) return null;
  const t = new Date(expiresAt).getTime();
  return Number.isNaN(t) ? null : Math.max(0, t - now.getTime());
}

/** « 14:32 » (minutes:secondes) ou « 1 h 05 » au-delà d'une heure. */
export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h} h ${pad(m)}` : `${pad(m)}:${pad(s)}`;
}
