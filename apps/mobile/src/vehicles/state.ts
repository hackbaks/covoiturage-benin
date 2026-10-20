import type { DocumentType, Vehicle } from '../api/types';
import type { DocumentRequirementsView, DriverDocumentView, VehicleEligibilityView } from '../api/stage8-vehicles';
import { formatDate } from '../lib/datetime';
import { DOCUMENT_LABELS, type Tone } from '../lib/format';

/** Pièces que chaque véhicule doit avoir quand l'API n'envoie pas la politique du pays (reprend la valeur par défaut de l'API). */
export const DEFAULT_VEHICLE_REQUIREMENTS: DocumentRequirementsView = {
  version: 1,
  driver: ['ID_CARD', 'DRIVING_LICENSE'],
  vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'],
  expiryRequired: ['INSURANCE'],
};

/** État d'un véhicule pour le conducteur : une teinte et un libellé, jamais la couleur seule. */
export type VehicleState = 'ACTIVE' | 'REVIEW' | 'MISSING' | 'EXPIRED' | 'BLOCKED' | 'INACTIVE';

export const VEHICLE_STATE_LABEL: Record<VehicleState, string> = {
  ACTIVE: 'Actif',
  REVIEW: 'Pièces en examen',
  MISSING: 'Pièces manquantes',
  EXPIRED: 'Pièce expirée',
  BLOCKED: 'Bloqué',
  INACTIVE: 'Désactivé',
};

export const VEHICLE_STATE_TONE: Record<VehicleState, Tone> = {
  ACTIVE: 'good',
  REVIEW: 'warn',
  MISSING: 'warn',
  EXPIRED: 'bad',
  BLOCKED: 'bad',
  INACTIVE: 'neutral',
};

/** Ce qui empêche une pièce d'être comptée : absente, refusée, expirée, sans échéance exigée, ou pas encore examinée. */
export type IssueKind = 'MISSING' | 'REJECTED' | 'EXPIRED' | 'NO_EXPIRY' | 'PENDING';

export interface VehicleIssue {
  type: DocumentType;
  kind: IssueKind;
  /** Pièce concernée, par exemple « Assurance ». */
  label: string;
  /** Ce qui ne va pas, par exemple « expirée le 15/02/2025 ». */
  problem: string;
  /** Ce qu'il faut faire. */
  fix: string;
  /** Vrai si le conducteur doit déposer une pièce (faux quand il suffit d'attendre l'examen). */
  needsUpload: boolean;
}

const labelOf = (t: DocumentType): string => DOCUMENT_LABELS[t] ?? t;

/**
 * Pièces à corriger pour un véhicule. Reprend la règle de l'API (`vehicleDocumentIssues`) mais renvoie des éléments
 * structurés : pour chaque type exigé, la meilleure pièce rattachée à CE véhicule compte (un renouvellement remplace l'ancienne).
 */
export function vehicleIssues(vehicleId: string, documents: readonly DriverDocumentView[], req: DocumentRequirementsView = DEFAULT_VEHICLE_REQUIREMENTS, now: Date = new Date()): VehicleIssue[] {
  const out: VehicleIssue[] = [];
  const mine = documents.filter((d) => d.vehicleId === vehicleId);
  for (const type of req.vehicle) {
    const label = labelOf(type);
    const base = { type, label };
    const ofType = mine.filter((d) => d.type === type);
    if (!ofType.length) {
      out.push({ ...base, kind: 'MISSING', problem: 'manquante', fix: `Ajoute ${label.toLowerCase()} de ce véhicule.`, needsUpload: true });
      continue;
    }
    const usable = ofType.filter((d) => d.status !== 'REJECTED');
    if (!usable.length) {
      const note = ofType.find((d) => d.reviewNote)?.reviewNote;
      out.push({ ...base, kind: 'REJECTED', problem: note ? `refusée : ${note}` : 'refusée', fix: `Remplace ${label.toLowerCase()} par une pièce valide.`, needsUpload: true });
      continue;
    }
    const current = usable.filter((d) => !d.expiresAt || new Date(d.expiresAt) > now);
    if (!current.length) {
      const last = usable.map((d) => d.expiresAt).filter((e): e is string => !!e).sort().pop();
      out.push({ ...base, kind: 'EXPIRED', problem: last ? `expirée le ${formatDate(last)}` : 'expirée', fix: `Ajoute ${label.toLowerCase()} à jour.`, needsUpload: true });
      continue;
    }
    const dated = current.filter((d) => d.expiresAt || !req.expiryRequired.includes(type));
    if (!dated.length) {
      out.push({ ...base, kind: 'NO_EXPIRY', problem: 'sans date d’expiration', fix: `Dépose à nouveau ${label.toLowerCase()} en indiquant sa date d’expiration.`, needsUpload: true });
      continue;
    }
    if (!dated.some((d) => d.status === 'VERIFIED')) {
      out.push({ ...base, kind: 'PENDING', problem: 'en cours d’examen', fix: 'Rien à faire : l’équipe examine cette pièce.', needsUpload: false });
    }
  }
  return out;
}

export interface StateInput {
  vehicle: Pick<Vehicle, 'id' | 'active' | 'verification'>;
  /** Le compte conducteur est suspendu ou expiré : aucun véhicule ne peut servir. */
  driverBlocked: boolean;
  issues: readonly VehicleIssue[];
  eligibility?: VehicleEligibilityView;
}

/** État affiché : bloqué > désactivé > expirée > manquantes > en examen > actif. */
export function vehicleState({ vehicle, driverBlocked, issues, eligibility }: StateInput): VehicleState {
  if (driverBlocked || vehicle.verification === 'REJECTED') return 'BLOCKED';
  if (vehicle.active === false) return 'INACTIVE';
  if (issues.some((i) => i.kind === 'EXPIRED')) return 'EXPIRED';
  if (issues.some((i) => i.needsUpload)) return 'MISSING';
  if (issues.length) return 'REVIEW';
  // Pièces en règle de notre côté mais l'API refuse la publication pour une raison que nous ne détaillons pas : on ne dit pas « actif ».
  if (eligibility && !eligibility.publishable) return 'REVIEW';
  return 'ACTIVE';
}

/** Phrase de ce qu'il faut corriger, pour la ligne de la liste (vide si rien). */
export function fixSummary(state: VehicleState, issues: readonly VehicleIssue[]): string {
  if (state === 'BLOCKED') return 'Compte conducteur bloqué ou véhicule refusé : ouvre la fiche pour le détail.';
  if (state === 'INACTIVE') return 'Véhicule désactivé : réactive-le pour publier.';
  return issues.map((i) => `${i.label} ${i.problem}`).join(' · ');
}
