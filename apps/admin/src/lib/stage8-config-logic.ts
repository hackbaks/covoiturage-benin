/**
 * Étape 8 — logique pure de la configuration multi-pays et de l'historique des règles financières.
 * Aucune dépendance au serveur : testée seule. L'API revalide tout et fait foi.
 */
import type { ActivationStatus, CancellationVersion, CommissionVersion, CorridorRow, DocumentRequirements } from './stage8-config-api';

// ------------------------------------------------------------------ pays

/** Devises sans décimale gérées par l'API (apps/api/src/countries/countries.constants.ts). */
export const ZERO_DECIMAL_CURRENCIES = ['XOF', 'XAF', 'GNF', 'RWF', 'KMF', 'DJF', 'BIF'] as const;

export const STATUS_WORDS: Record<ActivationStatus, string> = { ACTIVE: 'Ouvert', INACTIVE: 'Fermé' };
export const statusTone = (s: ActivationStatus): 'ok' | 'neutral' => (s === 'ACTIVE' ? 'ok' : 'neutral');

export interface CountryInput {
  isoCode?: string;
  name: string;
  currencyCode: string;
  timezone: string;
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('fr-FR', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Première erreur d'un formulaire de pays, ou `null`. `needsIso` : création (le code ISO n'est pas modifiable ensuite). */
export function validateCountry(input: CountryInput, needsIso: boolean): string | null {
  if (needsIso && !/^[A-Z]{2}$/.test(input.isoCode ?? '')) return 'Le code ISO est composé de deux lettres majuscules (par exemple BJ).';
  const name = input.name.trim();
  if (!name) return 'Le nom du pays est obligatoire.';
  if (name.length > 80) return 'Le nom du pays ne peut pas dépasser 80 caractères.';
  if (!(ZERO_DECIMAL_CURRENCIES as readonly string[]).includes(input.currencyCode)) return 'Cette devise n’est pas gérée : seules les devises sans décimale le sont.';
  if (!input.timezone.trim() || input.timezone.length > 64 || !isValidTimezone(input.timezone.trim())) return 'Le fuseau horaire est inconnu (exemple : Africa/Porto-Novo).';
  return null;
}

export function countryFromForm(form: FormData): CountryInput {
  return {
    isoCode: String(form.get('isoCode') ?? '').trim().toUpperCase(),
    name: String(form.get('name') ?? '').trim(),
    currencyCode: String(form.get('currencyCode') ?? '').trim().toUpperCase(),
    timezone: String(form.get('timezone') ?? '').trim(),
  };
}

// ----------------------------------------------------------------- villes

export function validateCity(name: string, latitude: number, longitude: number): string | null {
  if (!name.trim()) return 'Le nom de la ville est obligatoire.';
  if (name.trim().length > 80) return 'Le nom de la ville ne peut pas dépasser 80 caractères.';
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) return 'La latitude est un nombre entre -90 et 90.';
  if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) return 'La longitude est un nombre entre -180 et 180.';
  return null;
}

export const toNumber = (v: FormDataEntryValue | string | null | undefined): number => {
  const s = String(v ?? '').trim().replace(',', '.');
  return s === '' ? Number.NaN : Number(s);
};

// -------------------------------------------------------------- corridors

export const MAX_FARE_CAP_XOF = 1_000_000;

/** Corridor orienté : départ et arrivée doivent différer. */
export const sameCity = (originId: string, destinationId: string): boolean => !!originId && originId === destinationId;

/** Plafond saisi : vide = pas de plafond (`null`) ; sinon un entier de 0 à 1 000 000. `undefined` + message si invalide. */
export function parseFareCap(raw: string): { value: number | null; error: string | null } {
  const text = raw.trim().replace(/\s/g, '');
  if (text === '') return { value: null, error: null };
  const n = Number(text);
  if (!Number.isInteger(n) || n < 0 || n > MAX_FARE_CAP_XOF) {
    return { value: null, error: `Le plafond est un nombre entier de FCFA entre 0 et ${new Intl.NumberFormat('fr-FR').format(MAX_FARE_CAP_XOF)}.` };
  }
  return { value: n, error: null };
}

export function filterCorridors(rows: CorridorRow[], status: ActivationStatus | undefined): CorridorRow[] {
  return status ? rows.filter((r) => r.status === status) : rows;
}

// ------------------------------------------------------ réglages par pays

export type CountrySettingSection = 'prix' | 'corridors' | 'limites';

export const SETTING_SECTIONS: { id: CountrySettingSection; label: string }[] = [
  { id: 'prix', label: 'Prix' },
  { id: 'corridors', label: 'Corridors' },
  { id: 'limites', label: 'Limites' },
];

export interface CountrySettingDef {
  key: 'fare.cap' | 'corridors.required' | 'corridors.radiusKm' | 'limits.tripsPer24h' | 'booking.responseHours';
  section: CountrySettingSection;
  label: string;
  help: string;
}

/** Réglages propres à un pays ; bornes alignées sur SETTING_SCHEMAS (apps/api/src/admin/admin-settings.service.ts). */
export const COUNTRY_SETTINGS: CountrySettingDef[] = [
  { key: 'fare.cap', section: 'prix', label: 'Plafond de prix', help: 'Prix maximal au km et marge tolérée. Sans effet tant que le plafond n’est pas activé.' },
  { key: 'corridors.required', section: 'corridors', label: 'Corridors obligatoires', help: 'Si activé, un trajet doit être rattaché à un corridor ouvert pour être publié.' },
  { key: 'corridors.radiusKm', section: 'corridors', label: 'Rayon de correspondance du corridor (km)', help: 'Distance (2 à 100 km) autour d’une ville dans laquelle un départ ou une arrivée est rattaché au corridor.' },
  { key: 'limits.tripsPer24h', section: 'limites', label: 'Trajets publiables par 24 h', help: 'Nombre maximal de trajets qu’un conducteur peut publier par 24 heures (1 à 50).' },
  { key: 'booking.responseHours', section: 'limites', label: 'Délai de réponse du conducteur (heures)', help: 'Délai laissé au conducteur pour répondre à une demande (1 à 72 heures).' },
];

export const findCountrySetting = (key: string) => COUNTRY_SETTINGS.find((s) => s.key === key);

export function parseSettingSection(v: string | undefined): CountrySettingSection {
  return SETTING_SECTIONS.find((s) => s.id === v)?.id ?? 'prix';
}

/** Valeur à envoyer à l'API pour un réglage ; lève une erreur lisible si la saisie est inutilisable. */
export function countrySettingValue(key: string, form: FormData): unknown {
  const int = (name: string, label: string, min: number, max: number) => {
    const n = toNumber(form.get(name));
    if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${label} : nombre entier entre ${min} et ${max}.`);
    return n;
  };
  switch (key) {
    case 'fare.cap': {
      const perKmRaw = String(form.get('perKmXof') ?? '').trim();
      return {
        enabled: form.get('enabled') === 'true',
        perKmXof: perKmRaw === '' ? null : int('perKmXof', 'Prix maximum au km', 1, 10_000),
        marginPct: int('marginPct', 'Marge tolérée (%)', 0, 200),
      };
    }
    case 'corridors.required':
      return form.get('value') === 'true';
    case 'corridors.radiusKm':
      return int('value', 'Rayon', 2, 100);
    case 'limits.tripsPer24h':
      return int('value', 'Limite', 1, 50);
    case 'booking.responseHours':
      return int('value', 'Délai', 1, 72);
    default:
      throw new Error('Réglage inconnu.');
  }
}

/** Lecture humaine d'une valeur de réglage. */
export function describeSettingValue(key: string, value: unknown): string {
  if (value === undefined || value === null) return '—';
  switch (key) {
    case 'fare.cap': {
      const v = value as { enabled?: boolean; perKmXof?: number | null; marginPct?: number };
      const km = v.perKmXof === null || v.perKmXof === undefined ? 'aucun prix au km' : `${new Intl.NumberFormat('fr-FR').format(v.perKmXof)} FCFA/km`;
      return `${v.enabled ? 'Activé' : 'Désactivé'} · ${km} · marge ${v.marginPct ?? 0} %`;
    }
    case 'corridors.required':
      return value ? 'Oui' : 'Non';
    case 'corridors.radiusKm':
      return `${value} km`;
    case 'booking.responseHours':
      return `${value} h`;
    default:
      return String(value);
  }
}

export const SETTING_ORIGIN_LABELS: Record<string, string> = {
  country: 'Réglage propre à ce pays',
  global: 'Réglage global (tous les pays)',
  default: 'Valeur par défaut du serveur',
};

export function settingOriginLabel(origin: string | undefined): string {
  return (origin && SETTING_ORIGIN_LABELS[origin]) || '—';
}

// ------------------------------------------------------- pièces exigées

export type DocType = 'ID_CARD' | 'DRIVING_LICENSE' | 'VEHICLE_REGISTRATION' | 'INSURANCE' | 'PASSPORT' | 'TECHNICAL_INSPECTION' | 'OTHER';

export const DOC_LABELS: Record<DocType, string> = {
  ID_CARD: 'Pièce d’identité',
  DRIVING_LICENSE: 'Permis de conduire',
  VEHICLE_REGISTRATION: 'Carte grise',
  INSURANCE: 'Attestation d’assurance',
  PASSPORT: 'Passeport',
  TECHNICAL_INSPECTION: 'Contrôle technique',
  OTHER: 'Autre pièce',
};
export const docLabel = (t: string): string => DOC_LABELS[t as DocType] ?? t;

/** Types admis par liste (apps/api/src/drivers/document-requirements.ts). */
export const DRIVER_DOC_TYPES: DocType[] = ['ID_CARD', 'DRIVING_LICENSE', 'PASSPORT', 'OTHER'];
export const VEHICLE_DOC_TYPES: DocType[] = ['VEHICLE_REGISTRATION', 'INSURANCE', 'TECHNICAL_INSPECTION', 'OTHER'];

const pick = (form: FormData, name: string, allowed: readonly string[]): string[] =>
  form.getAll(name).map(String).filter((v, i, all) => allowed.includes(v) && all.indexOf(v) === i);

/** Nouvelle politique à publier : version = version en vigueur + 1 (0 si aucune). */
export function buildDocumentPolicy(currentVersion: number, form: FormData): DocumentRequirements {
  const driver = pick(form, 'driver', DRIVER_DOC_TYPES);
  const vehicle = pick(form, 'vehicle', VEHICLE_DOC_TYPES);
  const expiryRequired = pick(form, 'expiryRequired', [...driver, ...vehicle]);
  return { version: currentVersion + 1, driver, vehicle, expiryRequired };
}

export function validateDocumentPolicy(p: DocumentRequirements): string | null {
  if (p.driver.length === 0) return 'Au moins une pièce du conducteur est obligatoire.';
  return null;
}

export interface DocumentDiff {
  added: string[];
  removed: string[];
  expiryAdded: string[];
  expiryRemoved: string[];
}

const minus = (a: string[], b: string[]) => a.filter((x) => !b.includes(x));

/** Ce que la nouvelle politique change. Ajouter une pièce obligatoire bloque les conducteurs concernés dès la publication. */
export function documentDiff(current: DocumentRequirements | null, next: DocumentRequirements): DocumentDiff {
  const cur = current ?? { version: 0, driver: [], vehicle: [], expiryRequired: [] };
  const tag = (list: string[], scope: 'conducteur' | 'véhicule') => list.map((t) => `${docLabel(t)} (${scope})`);
  return {
    added: [...tag(minus(next.driver, cur.driver), 'conducteur'), ...tag(minus(next.vehicle, cur.vehicle), 'véhicule')],
    removed: [...tag(minus(cur.driver, next.driver), 'conducteur'), ...tag(minus(cur.vehicle, next.vehicle), 'véhicule')],
    expiryAdded: minus(next.expiryRequired, cur.expiryRequired).map(docLabel),
    expiryRemoved: minus(cur.expiryRequired, next.expiryRequired).map(docLabel),
  };
}

/** Une pièce ajoutée ou une échéance rendue obligatoire peut bloquer des conducteurs immédiatement. */
export const blocksImmediately = (d: DocumentDiff): boolean => d.added.length > 0 || d.expiryAdded.length > 0;

/** État du compteur « conducteurs et véhicules bloqués » (A7), calculé par le serveur sans effet de bord. */
export type PreviewState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ok'; blockedDrivers: number; blockedVehicles: number };

const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

/** Lit la réponse du calcul ; `null` si elle n'a pas la forme du contrat (jamais de chiffre inventé). */
export function parsePreview(raw: unknown): { blockedDrivers: number; blockedVehicles: number } | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const blockedDrivers = count(r.blockedDrivers);
  const blockedVehicles = count(r.blockedVehicles);
  return blockedDrivers === null || blockedVehicles === null ? null : { blockedDrivers, blockedVehicles };
}

export function previewSentence(blockedDrivers: number, blockedVehicles: number): string {
  if (blockedDrivers === 0 && blockedVehicles === 0) return 'Aucun conducteur ni véhicule ne serait bloqué.';
  return `${blockedDrivers} conducteur${blockedDrivers > 1 ? 's' : ''} et ${blockedVehicles} véhicule${blockedVehicles > 1 ? 's' : ''} seraient bloqués.`;
}

// ------------------------------------------- versions des règles financières

export type VersionState = 'IN_FORCE' | 'SCHEDULED' | 'PAST';

export const VERSION_STATE_LABELS: Record<VersionState, string> = { IN_FORCE: 'En vigueur', SCHEDULED: 'Programmée', PAST: 'Ancienne version' };

/** État de chaque version à l'instant `now` : en vigueur = la plus récente déjà effective ; programmée = effective plus tard. */
export function versionStates<T extends { version: number; effectiveFrom: string }>(versions: T[], now: Date = new Date()): Map<number, VersionState> {
  const states = new Map<number, VersionState>();
  const inForce = [...versions]
    .filter((v) => new Date(v.effectiveFrom).getTime() <= now.getTime())
    .sort((a, b) => b.version - a.version)[0];
  for (const v of versions) {
    if (new Date(v.effectiveFrom).getTime() > now.getTime()) states.set(v.version, 'SCHEDULED');
    else states.set(v.version, v.version === inForce?.version ? 'IN_FORCE' : 'PAST');
  }
  return states;
}

export const sortedVersions = <T extends { version: number }>(versions: T[]): T[] => [...versions].sort((a, b) => b.version - a.version);

const hours = (h: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(h)} h`;

/** Paliers d'annulation en phrases : « plus de 24 h avant : 100 % remboursé ». */
export function tierLines(tiers: { minHours: number; penaltyPct: number }[]): string[] {
  const t = [...tiers].sort((a, b) => b.minHours - a.minHours);
  return t.map((tier, i) => {
    const refund = Math.max(0, 100 - tier.penaltyPct);
    const prev = t[i - 1];
    const when = i === 0 ? `${hours(tier.minHours)} ou plus avant le départ` : tier.minHours === 0 ? `moins de ${hours(prev.minHours)} avant le départ` : `entre ${hours(tier.minHours)} et ${hours(prev.minHours)} avant le départ`;
    return `${when} : ${refund} % remboursé (pénalité ${tier.penaltyPct} %)`;
  });
}

export function describeCommission(p: Pick<CommissionVersion, 'mode' | 'value' | 'chargedTo'>): string {
  const amount = p.mode === 'PERCENT' ? `${p.value} %` : `${new Intl.NumberFormat('fr-FR').format(p.value)} FCFA`;
  return `${amount} ${p.mode === 'PERCENT' ? 'du prix' : 'par réservation'}, payée par le ${p.chargedTo === 'DRIVER' ? 'conducteur' : 'passager'}`;
}

export const describeTiers = (tiers: CancellationVersion['tiers']): string => tierLines(tiers).join(' ; ');

// ------------------------------------------------ date d'effet (A19)

/** L'Afrique/Porto-Novo est à UTC+1 toute l'année (pas d'heure d'été) : une saisie locale se convertit sans ambiguïté. */
const OFFSET = '+01:00';
export const MAX_SCHEDULE_AHEAD_MS = 366 * 24 * 3600 * 1000;

/** Date d'effet saisie (`datetime-local`, heure du Bénin). Vide = maintenant. Jamais dans le passé, au plus un an à l'avance. */
export function parseEffectiveFrom(raw: string | null | undefined, now: Date = new Date()): { iso: string | undefined; error: string | null } {
  const text = (raw ?? '').trim();
  if (!text) return { iso: undefined, error: null };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return { iso: undefined, error: 'La date d’effet est invalide.' };
  const at = new Date(`${text}:00${OFFSET}`);
  if (Number.isNaN(at.getTime())) return { iso: undefined, error: 'La date d’effet est invalide.' };
  if (at.getTime() < now.getTime() - 60_000) return { iso: undefined, error: 'La date d’effet ne peut pas être dans le passé.' };
  if (at.getTime() > now.getTime() + MAX_SCHEDULE_AHEAD_MS) return { iso: undefined, error: 'La date d’effet ne peut pas dépasser un an.' };
  return { iso: at.toISOString(), error: null };
}
