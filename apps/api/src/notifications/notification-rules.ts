import { DEFAULT_TIMEZONE, localHour } from '../common/timezone';
import { TEMPLATE_TYPES } from './templates';

/** Fuseau du Bénin : UTC+1 toute l'année (pas d'heure d'été). Sert de valeur par défaut quand le pays n'est pas connu. */
export const BENIN_OFFSET_HOURS = 1;
const HOUR_MS = 3_600_000;

/**
 * Événements qui passent toujours, même en plage silencieuse ou type désactivé : paiement, remboursement,
 * trajet imminent, urgence, annulation par le conducteur (spécification 11).
 */
const ALWAYS_DELIVERED = new Set([
  'PAYMENT_CONFIRMED',
  'PAYMENT_FAILED',
  'PAYMENT_EXPIRED',
  'PAYMENT_DISPUTED',
  'REFUND_DONE',
  'PAYOUT_RECEIVED',
  'TRIP_REMINDER',
  'EMERGENCY_ALERT',
  'TRIP_CANCELLED',
  'REPLACEMENT_NO_ALTERNATIVE',
  'REPLACEMENT_REFUND',
]);

/** Annulation d'une réservation : critique seulement si le conducteur (ou le système) en est à l'origine. */
export function isAlwaysDelivered(type: string, payload: unknown = {}): boolean {
  if (ALWAYS_DELIVERED.has(type)) return true;
  const by = (payload as { by?: unknown } | null)?.by;
  return type === 'BOOKING_CANCELLED' && (by === 'DRIVER' || by === 'SYSTEM');
}

/** Types que l'utilisateur peut désactiver : tous les types connus sauf ceux qui passent toujours. */
export function mutableTypes(): string[] {
  return TEMPLATE_TYPES.filter((t) => !ALWAYS_DELIVERED.has(t) && t !== 'BOOKING_CANCELLED');
}

export function isMuted(type: string, muted: readonly string[] | null | undefined, payload: unknown = {}): boolean {
  return !!muted?.includes(type) && !isAlwaysDelivered(type, payload);
}

export interface QuietHours {
  startHour: number | null;
  endHour: number | null;
}


export function isValidHour(h: unknown): h is number {
  return typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 23;
}

/** Vrai si `now` tombe dans la plage silencieuse (heure du Bénin ; la plage peut passer minuit). */
export function inQuietHours(now: Date, q: QuietHours, timeZone: string = DEFAULT_TIMEZONE): boolean {
  if (!isValidHour(q.startHour) || !isValidHour(q.endHour) || q.startHour === q.endHour) return false;
  const h = localHour(now, timeZone);
  return q.startHour < q.endHour ? h >= q.startHour && h < q.endHour : h >= q.startHour || h < q.endHour;
}

/** Instant où la plage silencieuse se termine (début de l'heure `endHour`), ou null hors plage. */
export function quietEnd(now: Date, q: QuietHours, timeZone: string = DEFAULT_TIMEZONE): Date | null {
  if (!inQuietHours(now, q, timeZone)) return null;
  const startOfHour = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
  for (let i = 1; i <= 24; i++) {
    const candidate = new Date(startOfHour + i * HOUR_MS);
    if (localHour(candidate, timeZone) === q.endHour) return candidate;
  }
  return null;
}

/** Contrôle d'une plage saisie : les deux heures ensemble, entières entre 0 et 23, et différentes. */
export function validateQuietHours(start: unknown, end: unknown): string | null {
  if ((start === null || start === undefined) && (end === null || end === undefined)) return null;
  if (!isValidHour(start) || !isValidHour(end)) return 'Indiquez les deux heures de la plage silencieuse (entiers de 0 à 23)';
  if (start === end) return 'La plage silencieuse ne peut pas commencer et finir à la même heure';
  return null;
}
