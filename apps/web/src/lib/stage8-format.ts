/** Logique pure de l'étape 8 du site public : libellés, montants, paliers. Aucune donnée inventée. */

export type DocumentType = 'ID_CARD' | 'DRIVING_LICENSE' | 'VEHICLE_REGISTRATION' | 'INSURANCE' | 'PASSPORT' | 'TECHNICAL_INSPECTION' | 'OTHER';

const DOCUMENT_LABELS: Record<DocumentType, string> = {
  ID_CARD: 'Pièce d’identité',
  DRIVING_LICENSE: 'Permis de conduire',
  VEHICLE_REGISTRATION: 'Carte grise',
  INSURANCE: 'Attestation d’assurance',
  PASSPORT: 'Passeport',
  TECHNICAL_INSPECTION: 'Contrôle technique',
  OTHER: 'Autre pièce',
};

/** Libellé lisible d'un type de pièce ; un type inconnu de ce site est montré tel quel plutôt que masqué. */
export function documentLabel(type: string): string {
  return DOCUMENT_LABELS[type as DocumentType] ?? type;
}

export type BookingMode = 'AUTOMATIC' | 'MANUAL';

export const BOOKING_MODE_LABELS: Record<BookingMode, string> = {
  AUTOMATIC: 'Confirmation immédiate',
  MANUAL: 'Sur demande',
};

export function bookingModeLabel(mode: string): string {
  return BOOKING_MODE_LABELS[mode as BookingMode] ?? 'Mode inconnu';
}

/** Montant dans la devise du trajet (unité mineure entière). Le franc CFA s'écrit « FCFA ». */
export function formatMoney(amount: number, currencyCode: string = 'XOF'): string {
  const n = new Intl.NumberFormat('fr-FR').format(amount).replace(/\s/g, ' ');
  const code = currencyCode === 'XOF' || currencyCode === 'XAF' ? 'FCFA' : currencyCode;
  return `${n} ${code}`;
}

export interface CancellationTier {
  minHours: number;
  penaltyPct: number;
}

export interface CancellationPolicyView {
  version: number;
  tiers: CancellationTier[];
  /** Date d'effet de la version (ISO). Absente ou 1970-01-01 : aucune version publiée, valeur du code. */
  effectiveFrom?: string;
}

/** Date d'entrée en vigueur lisible (heure du Bénin) ; `null` si elle manque, est illisible ou vaut l'époque (valeur par défaut). */
export function effectiveSince(iso: string | undefined | null): string | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t) || t <= 0) return null;
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Africa/Porto-Novo' }).format(new Date(t));
}

export interface TierRow {
  /** Plage horaire avant le départ, en toutes lettres. */
  window: string;
  penaltyPct: number;
  refundPct: number;
  /** Libellé du résultat : le pourcentage n'est jamais seul. */
  outcome: string;
}

const hours = (n: number) => `${n} heure${n > 1 ? 's' : ''}`;

/** Paliers classés du plus long au plus court délai, avec la plage « de X h à Y h avant le départ ». */
export function tierRows(tiers: readonly CancellationTier[]): TierRow[] {
  const sorted = [...tiers].sort((a, b) => b.minHours - a.minHours);
  return sorted.map((t, i) => {
    const upper = i === 0 ? null : sorted[i - 1].minHours;
    let window: string;
    if (i === 0) window = `Plus de ${hours(t.minHours)} avant le départ`;
    else if (t.minHours === 0) window = `Moins de ${hours(upper as number)} avant le départ, ou départ dépassé`;
    else window = `Entre ${hours(t.minHours)} et ${hours(upper as number)} avant le départ`;
    const refundPct = 100 - t.penaltyPct;
    return {
      window,
      penaltyPct: t.penaltyPct,
      refundPct,
      outcome: t.penaltyPct === 0 ? 'Remboursement intégral' : `Retenue de ${t.penaltyPct} %, remboursement de ${refundPct} %`,
    };
  });
}

/** Valide la forme reçue de l'API ; renvoie null si elle est inexploitable. */
export function parseCancellationPolicy(raw: unknown): CancellationPolicyView | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { version?: unknown; tiers?: unknown };
  if (typeof r.version !== 'number' || !Array.isArray(r.tiers) || r.tiers.length === 0) return null;
  const tiers: CancellationTier[] = [];
  for (const t of r.tiers) {
    if (!t || typeof t !== 'object') return null;
    const { minHours, penaltyPct } = t as Record<string, unknown>;
    if (typeof minHours !== 'number' || typeof penaltyPct !== 'number') return null;
    tiers.push({ minHours, penaltyPct });
  }
  const effectiveFrom = typeof (raw as { effectiveFrom?: unknown }).effectiveFrom === 'string' ? (raw as { effectiveFrom: string }).effectiveFrom : undefined;
  return { version: r.version, tiers, ...(effectiveFrom ? { effectiveFrom } : {}) };
}

export interface CountryView {
  id: string;
  isoCode: string;
  name: string;
  currencyCode: string;
  timezone?: string;
}

export interface CorridorView {
  id: string;
  origin: { name: string; lat?: number; lng?: number };
  destination: { name: string; lat?: number; lng?: number };
}

export interface DocumentRequirementsView {
  version: number;
  driver: string[];
  vehicle: string[];
  expiryRequired: string[];
}

export function parseDocumentRequirements(raw: unknown): DocumentRequirementsView | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null);
  const driver = list(r.driver);
  const vehicle = list(r.vehicle);
  const expiryRequired = list(r.expiryRequired);
  if (typeof r.version !== 'number' || !driver || !vehicle || !expiryRequired) return null;
  return { version: r.version, driver, vehicle, expiryRequired };
}

/** « Cotonou → Porto-Novo » */
export function corridorLabel(c: CorridorView): string {
  return `${c.origin.name} → ${c.destination.name}`;
}
