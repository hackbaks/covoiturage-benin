/**
 * Fuseaux horaires IANA : fonctions pures, sans dépendance. Le fuseau vient du pays (`Country.timezone`),
 * le Bénin n'étant que la valeur par défaut. Le décalage est toujours calculé à l'instant considéré,
 * ce qui reste exact pour un pays qui change d'heure en été.
 */
export const DEFAULT_TIMEZONE = 'Africa/Porto-Novo';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    formatters.set(tz, f);
  }
  return f;
}

export interface LocalParts {
  year: number;
  month: number; // 0 à 11
  day: number;
  hour: number;
  minute: number;
}

/** Date et heure locales (dans `tz`) d'un instant. */
export function localParts(d: Date, tz: string = DEFAULT_TIMEZONE): LocalParts {
  const p: Record<string, number> = {};
  for (const part of formatter(tz).formatToParts(d)) if (part.type !== 'literal') p[part.type] = Number(part.value);
  return { year: p.year, month: p.month - 1, day: p.day, hour: p.hour, minute: p.minute };
}

/** Décalage (ms) du fuseau par rapport à UTC à l'instant `d`. */
export function offsetMs(d: Date, tz: string = DEFAULT_TIMEZONE): number {
  const l = localParts(d, tz);
  const asUtc = Date.UTC(l.year, l.month, l.day, l.hour, l.minute);
  return asUtc - Math.floor(d.getTime() / 60_000) * 60_000;
}

export function localHour(d: Date, tz: string = DEFAULT_TIMEZONE): number {
  return localParts(d, tz).hour;
}

/** Instant UTC d'une date et heure locales « HH:mm » dans `tz`. */
export function localToUtc(year: number, month: number, day: number, time: string, tz: string = DEFAULT_TIMEZONE): Date {
  const [h, m] = time.split(':').map(Number);
  const guess = Date.UTC(year, month, day, h, m);
  // Deux passes : le décalage doit être celui de l'instant visé, pas celui de l'estimation.
  const first = guess - offsetMs(new Date(guess), tz);
  return new Date(guess - offsetMs(new Date(first), tz));
}

/** Dernière milliseconde de la journée locale qui contient `d`, exprimée en instant UTC. */
export function endOfLocalDay(d: Date, tz: string = DEFAULT_TIMEZONE): Date {
  const l = localParts(d, tz);
  return new Date(localToUtc(l.year, l.month, l.day + 1, '00:00', tz).getTime() - 1);
}

export function sameLocalDay(a: Date, b: Date, tz: string = DEFAULT_TIMEZONE): boolean {
  return endOfLocalDay(a, tz).getTime() === endOfLocalDay(b, tz).getTime();
}

export { HOUR_MS, DAY_MS };
