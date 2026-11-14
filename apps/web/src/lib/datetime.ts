/*
 * Copie de apps/mobile/src/lib/datetime.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
/**
 * Dates en heure du Bénin (UTC+1 toute l'année, pas d'heure d'été).
 * Calcul manuel plutôt que `Intl` : le support des fuseaux horaires varie selon les appareils Android.
 */
const OFFSET_MS = 3_600_000;
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => new Date(d.getTime() + OFFSET_MS); // lire ensuite avec les getters UTC

export function formatTime(value: string | Date): string {
  const l = local(new Date(value));
  return `${pad(l.getUTCHours())}:${pad(l.getUTCMinutes())}`;
}

/** « mar. 13 oct. » */
export function formatDay(value: string | Date): string {
  const l = local(new Date(value));
  return `${DAYS[l.getUTCDay()]} ${l.getUTCDate()} ${MONTHS[l.getUTCMonth()]}`;
}

/** « mar. 13 oct. · 07:30 » */
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : `${formatDay(d)} · ${formatTime(d)}`;
}

/** Jour relatif quand c'est utile : « Aujourd'hui », « Demain », sinon la date. */
export function formatRelativeDay(value: string | Date, now = new Date()): string {
  const dayStart = (d: Date) => Math.floor(local(d).getTime() / 86_400_000);
  const diff = dayStart(new Date(value)) - dayStart(now);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  return formatDay(value);
}

/**
 * Compose une date à partir des champs affichés par les sélecteurs de l'appareil, lus comme une heure du Bénin.
 * (L'utilisateur choisit « 07:30 » : c'est 07:30 à Cotonou, quel que soit le fuseau réglé sur le téléphone.)
 */
export function fromWallClock(date: Date, time: Date): Date {
  return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), time.getHours(), time.getMinutes()) - OFFSET_MS);
}

/** L'inverse : les champs à afficher dans les sélecteurs pour une date donnée. */
export function toWallClock(value: Date): { date: Date; time: Date } {
  const l = local(value);
  const date = new Date(l.getUTCFullYear(), l.getUTCMonth(), l.getUTCDate());
  const time = new Date(2000, 0, 1, l.getUTCHours(), l.getUTCMinutes());
  return { date, time };
}

/** Prochain créneau arrondi à 15 minutes, au moins `minutesAhead` minutes dans le futur. */
export function nextSlot(now = new Date(), minutesAhead = 30): Date {
  const ms = now.getTime() + minutesAhead * 60_000;
  return new Date(Math.ceil(ms / 900_000) * 900_000);
}

export const WEEKDAYS = [
  { iso: 1, short: 'Lun', long: 'Lundi' },
  { iso: 2, short: 'Mar', long: 'Mardi' },
  { iso: 3, short: 'Mer', long: 'Mercredi' },
  { iso: 4, short: 'Jeu', long: 'Jeudi' },
  { iso: 5, short: 'Ven', long: 'Vendredi' },
  { iso: 6, short: 'Sam', long: 'Samedi' },
  { iso: 7, short: 'Dim', long: 'Dimanche' },
] as const;

export function weekdaysLabel(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  if (sorted.join() === '1,2,3,4,5') return 'Du lundi au vendredi';
  if (sorted.length === 7) return 'Tous les jours';
  return sorted.map((d) => WEEKDAYS.find((w) => w.iso === d)?.short ?? '').join(', ');
}

/** Durée lisible : « 45 min », « 1 h 05 ». */
export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${Math.max(0, Math.round(minutes))} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h} h ${pad(m)}` : `${h} h`;
}

/** « 31/12/2027 » (heure du Bénin). */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = local(new Date(value));
  if (Number.isNaN(d.getTime())) return '—';
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
