/**
 * Champs date et heure du navigateur (`<input type="date">`, `<input type="time">`) lus comme une heure du Bénin (UTC+1 toute l'année).
 * L'utilisateur choisit « 07:30 » : c'est 07:30 à Cotonou, quel que soit le fuseau réglé sur son appareil (même règle que le mobile).
 * Calcul sur les getters UTC uniquement : le fuseau du navigateur n'intervient jamais.
 */
const OFFSET_MS = 3_600_000;
const pad = (n: number) => String(n).padStart(2, '0');

export interface InputValues {
  /** `AAAA-MM-JJ` */
  date: string;
  /** `HH:MM` */
  time: string;
}

export function toInputValues(value: Date): InputValues {
  const l = new Date(value.getTime() + OFFSET_MS);
  return { date: `${l.getUTCFullYear()}-${pad(l.getUTCMonth() + 1)}-${pad(l.getUTCDate())}`, time: `${pad(l.getUTCHours())}:${pad(l.getUTCMinutes())}` };
}

/** Date à partir des deux champs ; `null` si l'un est vide ou invalide (31 février, 25:00…). */
export function fromInputValues(date: string, time: string): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, mo, da, h, mi] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2])];
  const out = new Date(Date.UTC(y, mo - 1, da, h, mi) - OFFSET_MS);
  const back = toInputValues(out);
  return back.date === date && back.time === time ? out : null; // refuse les dates qui « débordent » (31/02 → 03/03)
}
