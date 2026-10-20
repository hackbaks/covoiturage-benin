import type { DocumentType, Vehicle } from '../api/types';
import type { DriverDocumentV2, DriverProfileV2 } from '../api/stage8-driver';
import { DRIVER_STATUS_TONE, type DriverStatus } from '../lib/driver-status';
import { DOCUMENT_LABELS, type Tone } from '../lib/format';
import { formatDate } from '../lib/datetime';
import { parseFrDate } from '../lib/input';
import type { IconName } from '../ui/components';

/**
 * Logique pure du dossier conducteur (étape 8, B1 à B4). Tout est calculé à partir de `GET /drivers/me` :
 * aucune pièce, aucun délai ni aucun critère n'est inventé.
 */

// ---- Statut du dossier

const STATUS_LABEL: Record<DriverStatus, string> = {
  DRAFT: 'Incomplet',
  PENDING_REVIEW: 'En examen',
  APPROVED: 'Approuvé',
  REJECTED: 'Refusé',
  SUSPENDED: 'Suspendu',
  EXPIRED: 'Expiré',
};

export interface DriverStatusSummary {
  label: string;
  tone: Tone;
  message: string;
}

/** Libellé, teinte et phrase du statut. « Complément demandé » reste un dossier en examen côté API : on l'affiche clairement. */
export function driverStatusSummary(status: DriverStatus, complementsRequested = false): DriverStatusSummary {
  if (status === 'PENDING_REVIEW' && complementsRequested) {
    return { label: 'Complément demandé', tone: 'warn', message: 'L’équipe de vérification attend un complément de ta part. Ton dossier reste en examen.' };
  }
  const message: Record<DriverStatus, string> = {
    DRAFT: 'Ton dossier est incomplet. Dépose tes pièces pour qu’il puisse être examiné.',
    PENDING_REVIEW: 'Ton dossier est en cours d’examen par l’équipe de vérification.',
    APPROVED: 'Ton dossier est approuvé.',
    REJECTED: 'Ton dossier a été refusé. Corrige ce qui est signalé et dépose les pièces concernées.',
    SUSPENDED: 'Ton compte conducteur est suspendu.',
    EXPIRED: 'Une pièce de ton dossier est arrivée à échéance.',
  };
  return { label: STATUS_LABEL[status], tone: DRIVER_STATUS_TONE[status], message: message[status] };
}

// ---- État d'une pièce

export type SlotKind = 'MISSING' | 'PENDING' | 'TO_COMPLETE' | 'VERIFIED' | 'REJECTED' | 'EXPIRED' | 'NO_EXPIRY';

export const SLOT_LABEL: Record<SlotKind, string> = {
  MISSING: 'Manquante',
  PENDING: 'En examen',
  TO_COMPLETE: 'À compléter',
  VERIFIED: 'Validée',
  REJECTED: 'Refusée',
  EXPIRED: 'Expirée',
  NO_EXPIRY: 'Date manquante',
};

export const SLOT_TONE: Record<SlotKind, Tone> = {
  MISSING: 'bad',
  PENDING: 'warn',
  TO_COMPLETE: 'warn',
  VERIFIED: 'good',
  REJECTED: 'bad',
  EXPIRED: 'bad',
  NO_EXPIRY: 'warn',
};

export const SLOT_ICON: Record<SlotKind, IconName> = {
  MISSING: 'upload',
  PENDING: 'clock',
  TO_COMPLETE: 'edit-3',
  VERIFIED: 'check',
  REJECTED: 'x',
  EXPIRED: 'alert-triangle',
  NO_EXPIRY: 'calendar',
};

export const TYPE_ICON: Record<DocumentType, IconName> = {
  ID_CARD: 'user',
  PASSPORT: 'book-open',
  DRIVING_LICENSE: 'credit-card',
  VEHICLE_REGISTRATION: 'file-text',
  INSURANCE: 'shield',
  TECHNICAL_INSPECTION: 'tool',
  OTHER: 'file',
};

export const documentTitle = (type: DocumentType): string => DOCUMENT_LABELS[type] ?? type;

/** État d'une pièce déposée. Reprend les règles de l'API : refusée, échue ou sans date exigée ne comptent pas. */
export function docKind(doc: Pick<DriverDocumentV2, 'type' | 'status' | 'expiresAt'>, expiryRequired: readonly DocumentType[], now: Date = new Date()): SlotKind {
  if (doc.status === 'REJECTED') return 'REJECTED';
  if (doc.expiresAt && new Date(doc.expiresAt) <= now) return 'EXPIRED';
  if (!doc.expiresAt && expiryRequired.includes(doc.type)) return 'NO_EXPIRY';
  if (doc.status === 'VERIFIED') return 'VERIFIED';
  if (doc.status === 'TO_COMPLETE') return 'TO_COMPLETE';
  return 'PENDING';
}

const RANK: Record<SlotKind, number> = { VERIFIED: 0, PENDING: 1, TO_COMPLETE: 1, NO_EXPIRY: 2, EXPIRED: 3, REJECTED: 4, MISSING: 5 };

export interface Slot {
  key: string;
  type: DocumentType;
  vehicle: Vehicle | null;
  /** Pièce de véhicule alors qu'aucun véhicule actif n'existe : il faut d'abord en ajouter un. */
  needsVehicle: boolean;
  kind: SlotKind;
  /** Meilleure pièce déposée pour cet emplacement (la plus récente à rang égal). */
  doc: DriverDocumentV2 | null;
}

/** Meilleure pièce parmi celles du même type rattachées au même véhicule (ou à personne). */
export function slotFor(docs: readonly DriverDocumentV2[], type: DocumentType, vehicleId: string | null, expiryRequired: readonly DocumentType[], now: Date = new Date()): { kind: SlotKind; doc: DriverDocumentV2 | null } {
  const mine = docs.filter((d) => d.type === type && (d.vehicleId ?? null) === vehicleId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  let best: { kind: SlotKind; doc: DriverDocumentV2 } | null = null;
  for (const doc of mine) {
    const kind = docKind(doc, expiryRequired, now);
    if (!best || RANK[kind] < RANK[best.kind]) best = { kind, doc };
  }
  return best ?? { kind: 'MISSING', doc: null };
}

const isActive = (v: Vehicle) => v.active !== false;

/** Véhicule de référence : la publication exige un seul véhicule en règle. On retient le publiable, sinon celui qui a le plus de pièces validées. */
export function referenceVehicle(p: DriverProfileV2, now: Date = new Date()): Vehicle | null {
  const active = p.vehicles.filter(isActive);
  if (!active.length) return null;
  const publishable = active.find((v) => p.eligibility.vehicles?.some((e) => e.vehicleId === v.id && e.publishable));
  if (publishable) return publishable;
  const score = (v: Vehicle) => p.requiredDocuments.vehicle.filter((t) => slotFor(p.documents, t, v.id, p.requiredDocuments.expiryRequired, now).kind === 'VERIFIED').length;
  return [...active].sort((a, b) => score(b) - score(a))[0]!;
}

/** Emplacements de pièces exigées : pièces du conducteur, puis celles du véhicule de référence (ou « véhicule à ajouter »). */
export function requiredSlots(p: DriverProfileV2, now: Date = new Date()): Slot[] {
  const req = p.requiredDocuments;
  const out: Slot[] = req.driver.map((type) => ({ key: `driver:${type}`, type, vehicle: null, needsVehicle: false, ...slotFor(p.documents, type, null, req.expiryRequired, now) }));
  const ref = referenceVehicle(p, now);
  for (const type of req.vehicle) {
    out.push(ref
      ? { key: `${ref.id}:${type}`, type, vehicle: ref, needsVehicle: false, ...slotFor(p.documents, type, ref.id, req.expiryRequired, now) }
      : { key: `none:${type}`, type, vehicle: null, needsVehicle: true, kind: 'MISSING', doc: null });
  }
  return out;
}

/** Emplacements d'un véhicule précis (écran « Mes pièces »). */
export function vehicleSlots(p: DriverProfileV2, vehicle: Vehicle, now: Date = new Date()): Slot[] {
  return p.requiredDocuments.vehicle.map((type) => ({ key: `${vehicle.id}:${type}`, type, vehicle, needsVehicle: false, ...slotFor(p.documents, type, vehicle.id, p.requiredDocuments.expiryRequired, now) }));
}

export function driverSlots(p: DriverProfileV2, now: Date = new Date()): Slot[] {
  return requiredSlots(p, now).filter((s) => !s.vehicle && !s.needsVehicle);
}

/** Progression « n/N pièces validées » : calculée sur les pièces exigées, jamais estimée. */
export function documentProgress(p: DriverProfileV2, now: Date = new Date()): { done: number; total: number; ratio: number } {
  const slots = requiredSlots(p, now);
  const done = slots.filter((s) => s.kind === 'VERIFIED').length;
  return { done, total: slots.length, ratio: slots.length ? done / slots.length : 0 };
}

/** Pièces déposées qui ne sont pas exigées (passeport, contrôle technique…). */
export function otherDocuments(p: DriverProfileV2): DriverDocumentV2[] {
  const req = p.requiredDocuments;
  return p.documents
    .filter((d) => !(d.vehicleId ? req.vehicle : req.driver).includes(d.type))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// ---- Détail d'une ligne

/** Texte secondaire d'un emplacement : uniquement des faits venant de l'API (échéance, motif, date de dépôt). */
export function slotDetail(slot: Pick<Slot, 'kind' | 'doc' | 'vehicle' | 'needsVehicle'>): string {
  const { kind, doc } = slot;
  switch (kind) {
    case 'MISSING':
      return slot.needsVehicle ? 'Ajoute d’abord un véhicule' : 'Pièce obligatoire non transmise';
    case 'VERIFIED':
      return doc?.expiresAt ? `Valable jusqu’au ${formatDate(doc.expiresAt)}` : 'Pièce validée';
    case 'EXPIRED':
      return doc?.expiresAt ? `Échue le ${formatDate(doc.expiresAt)}` : 'Pièce échue';
    case 'NO_EXPIRY':
      return 'Date d’expiration à renseigner';
    case 'REJECTED':
      return doc?.reviewNote?.trim() || 'Pièce refusée';
    case 'TO_COMPLETE':
      return doc?.reviewNote?.trim() || 'Complément demandé';
    default:
      return doc ? `Déposée le ${formatDate(doc.createdAt)}` : 'En cours d’examen';
  }
}

// ---- « Pourquoi je ne peux pas publier »

export interface Criterion {
  key: string;
  icon: IconName;
  title: string;
  detail?: string;
  kind: 'good' | 'warn' | 'bad';
  badge: string;
  target: { pathname: string; params?: Record<string, string> } | null;
}

export function slotTarget(s: Pick<Slot, 'doc' | 'type' | 'vehicle' | 'needsVehicle'>): Criterion['target'] {
  if (s.needsVehicle) return { pathname: '/driver/vehicle-new' };
  if (s.doc) return { pathname: '/driver/piece/[id]', params: { id: s.doc.id } };
  return { pathname: '/driver/piece-new', params: { type: s.type, ...(s.vehicle ? { vehicleId: s.vehicle.id } : {}) } };
}

/** Critères réels de publication : compte, dossier, véhicule actif, chaque pièce exigée. Le nombre à régler vient de cette liste. */
export function publishCriteria(p: DriverProfileV2, now: Date = new Date()): Criterion[] {
  const out: Criterion[] = [];
  const summary = driverStatusSummary(p.status, p.complementsRequested);
  if (p.status === 'SUSPENDED' || p.status === 'EXPIRED') {
    out.push({ key: 'account', icon: 'lock', title: 'Compte conducteur', detail: summary.message, kind: 'bad', badge: summary.label, target: { pathname: '/driver/suspendu' } });
  }
  out.push({
    key: 'review',
    icon: 'user-check',
    title: 'Dossier vérifié',
    detail: p.status === 'APPROVED' ? undefined : p.complementsRequested ? 'Complément demandé par l’équipe de vérification' : summary.message,
    kind: p.status === 'APPROVED' ? 'good' : p.status === 'REJECTED' ? 'bad' : 'warn',
    badge: p.status === 'APPROVED' ? 'Validé' : summary.label,
    target: null,
  });
  const slots = requiredSlots(p, now);
  for (const s of slots.filter((x) => !x.vehicle && !x.needsVehicle)) out.push(slotCriterion(s));
  const active = p.vehicles.filter(isActive);
  const ref = referenceVehicle(p, now);
  out.push({
    key: 'vehicle',
    icon: 'truck',
    title: 'Véhicule actif',
    detail: ref ? `${ref.brand} ${ref.model} · ${ref.plate}` : 'Aucun véhicule actif',
    kind: active.length ? 'good' : 'bad',
    badge: active.length ? 'Enregistré' : 'Aucun',
    target: active.length ? null : { pathname: '/driver/vehicle-new' },
  });
  for (const s of slots.filter((x) => x.vehicle || x.needsVehicle)) out.push(slotCriterion(s));
  return out;
}

function slotCriterion(s: Slot): Criterion {
  const tone = SLOT_TONE[s.kind];
  return {
    key: s.key,
    icon: TYPE_ICON[s.type],
    title: documentTitle(s.type) + (s.vehicle ? ` · ${s.vehicle.plate}` : ''),
    detail: slotDetail(s),
    kind: tone === 'good' ? 'good' : tone === 'bad' ? 'bad' : 'warn',
    badge: SLOT_LABEL[s.kind],
    target: slotTarget(s),
  };
}

/** Nombre de critères à régler (ceux qui ne sont pas au vert). */
export const criteriaToFix = (list: readonly Criterion[]): number => list.filter((c) => c.kind !== 'good').length;

// ---- Dépôt d'une pièce

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

export interface DepositInput {
  type: DocumentType | undefined;
  expiryInput: string;
  expiryRequired: boolean;
  file: { size?: number } | null;
  now?: Date;
}

/** Message d'erreur à afficher avant l'envoi, ou null si le dépôt peut partir. Renvoie aussi la date ISO analysée. */
export function validateDeposit(i: DepositInput): { error: string | null; expiresAt?: string } {
  if (!i.type) return { error: 'Type de pièce inconnu.' };
  const raw = i.expiryInput.trim();
  let expiresAt: string | undefined;
  if (raw) {
    const parsed = parseFrDate(raw);
    if (!parsed) return { error: 'Date d’expiration invalide. Exemple : 31/12/2027' };
    if (new Date(parsed) <= (i.now ?? new Date())) return { error: 'Cette pièce est déjà échue : dépose une pièce en cours de validité.' };
    expiresAt = parsed;
  } else if (i.expiryRequired) {
    return { error: 'La date d’expiration est obligatoire pour cette pièce.' };
  }
  if (!i.file) return { error: 'Ajoute d’abord la photo ou le PDF de la pièce.' };
  if (i.file.size && i.file.size > MAX_DOCUMENT_BYTES) return { error: 'Fichier trop lourd (5 Mo maximum).' };
  return { error: null, expiresAt };
}

/** Déposer une pièce personnelle remet le dossier en examen côté API (`POST /drivers/documents` sans véhicule). */
export const resetsReview = (vehicleId: string | undefined): boolean => !vehicleId;

export const DOCUMENT_TYPES: readonly DocumentType[] = ['ID_CARD', 'PASSPORT', 'DRIVING_LICENSE', 'VEHICLE_REGISTRATION', 'INSURANCE', 'TECHNICAL_INSPECTION', 'OTHER'];
export const isDocumentType = (v: unknown): v is DocumentType => typeof v === 'string' && (DOCUMENT_TYPES as readonly string[]).includes(v);
