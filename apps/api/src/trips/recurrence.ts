import { DEFAULT_TIMEZONE, localParts, localToUtc } from '../common/timezone';

/** Le Bénin est en UTC+1 toute l'année (pas d'heure d'été). Valeur historique, conservée pour les appelants existants. */
export const BENIN_UTC_OFFSET_HOURS = 1;

export interface RecurrenceRule {
  /** Jours ISO : 1 = lundi … 7 = dimanche. */
  weekdays: number[];
  /** Heure locale "HH:mm". */
  departureTime: string;
  validFrom: Date;
  validUntil: Date | null;
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * Occurrences (instants UTC) d'une règle entre `from` (inclus) et `from + days` (exclu).
 * Seules les occurrences futures et dans la période de validité sont renvoyées.
 */
export function occurrencesBetween(rule: RecurrenceRule, from: Date, days: number, timeZone: string = DEFAULT_TIMEZONE): Date[] {
  const result: Date[] = [];
  // Jour local courant dans le fuseau du pays
  const { year: y, month: mo, day: d } = localParts(from, timeZone);

  for (let i = 0; i < days; i++) {
    const day = new Date(Date.UTC(y, mo, d + i));
    const isoWeekday = ((day.getUTCDay() + 6) % 7) + 1;
    if (!rule.weekdays.includes(isoWeekday)) continue;
    const at = localToUtc(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), rule.departureTime, timeZone);
    if (at <= from) continue;
    if (at < rule.validFrom) continue;
    if (rule.validUntil && at > rule.validUntil) continue;
    result.push(at);
  }
  return result;
}
