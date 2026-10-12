/** Le Bénin est en UTC+1 toute l'année (pas d'heure d'été). */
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

/** Convertit une date locale béninoise (année, mois, jour, heure) en instant UTC. */
function beninToUtc(year: number, month: number, day: number, time: string): Date {
  const [h, m] = time.split(':').map(Number);
  return new Date(Date.UTC(year, month, day, h - BENIN_UTC_OFFSET_HOURS, m));
}

/**
 * Occurrences (instants UTC) d'une règle entre `from` (inclus) et `from + days` (exclu).
 * Seules les occurrences futures et dans la période de validité sont renvoyées.
 */
export function occurrencesBetween(rule: RecurrenceRule, from: Date, days: number): Date[] {
  const result: Date[] = [];
  // Jour local courant au Bénin
  const local = new Date(from.getTime() + BENIN_UTC_OFFSET_HOURS * 3_600_000);
  const y = local.getUTCFullYear();
  const mo = local.getUTCMonth();
  const d = local.getUTCDate();

  for (let i = 0; i < days; i++) {
    const day = new Date(Date.UTC(y, mo, d + i));
    const isoWeekday = ((day.getUTCDay() + 6) % 7) + 1;
    if (!rule.weekdays.includes(isoWeekday)) continue;
    const at = beninToUtc(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), rule.departureTime);
    if (at <= from) continue;
    if (at < rule.validFrom) continue;
    if (rule.validUntil && at > rule.validUntil) continue;
    result.push(at);
  }
  return result;
}
