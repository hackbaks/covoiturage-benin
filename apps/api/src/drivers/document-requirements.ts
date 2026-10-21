import { DocumentType, VerificationStatus } from '@prisma/client';

/**
 * Pièces exigées pour publier (cahier des charges 3.2 et 3.3), configurables par pays (réglage `drivers.documents`).
 * - `driver` : pièces personnelles du conducteur ;
 * - `vehicle` : pièces que chaque véhicule utilisé pour publier doit avoir ;
 * - `expiryRequired` : pièces dont la date d'expiration est obligatoire (une assurance sans échéance ne prouve rien).
 * `version` identifie la politique : elle est enregistrée à l'approbation d'un conducteur.
 */
export interface DocumentRequirements {
  version: number;
  driver: DocumentType[];
  vehicle: DocumentType[];
  expiryRequired: DocumentType[];
}

export const DEFAULT_DOCUMENT_REQUIREMENTS: DocumentRequirements = {
  version: 1,
  driver: [DocumentType.ID_CARD, DocumentType.DRIVING_LICENSE],
  vehicle: [DocumentType.VEHICLE_REGISTRATION, DocumentType.INSURANCE],
  expiryRequired: [DocumentType.INSURANCE],
};

/** Les quatre champs publiés de la politique (rien d'autre du réglage stocké ne sort de l'API). */
export function pickDocumentRequirements(r: DocumentRequirements): DocumentRequirements {
  return { version: r.version, driver: [...r.driver], vehicle: [...r.vehicle], expiryRequired: [...r.expiryRequired] };
}

/** Types admissibles dans chaque liste (le véhicule : ceux qui se rattachent à un véhicule). */
export const DRIVER_REQUIREMENT_TYPES: readonly DocumentType[] = [DocumentType.ID_CARD, DocumentType.DRIVING_LICENSE, DocumentType.PASSPORT, DocumentType.OTHER];
export const VEHICLE_REQUIREMENT_TYPES: readonly DocumentType[] = [DocumentType.VEHICLE_REGISTRATION, DocumentType.INSURANCE, DocumentType.TECHNICAL_INSPECTION, DocumentType.OTHER];

const LABELS: Record<DocumentType, string> = {
  ID_CARD: "pièce d'identité",
  DRIVING_LICENSE: 'permis de conduire',
  VEHICLE_REGISTRATION: 'carte grise',
  INSURANCE: "attestation d'assurance",
  PASSPORT: 'passeport',
  TECHNICAL_INSPECTION: 'contrôle technique',
  OTHER: 'autre pièce',
};
export const documentLabel = (type: DocumentType): string => LABELS[type] ?? type;

export interface RequirementDoc {
  type: DocumentType;
  expiresAt: Date | null;
  status: VerificationStatus;
  vehicleId?: string | null;
}

/** Pourquoi une pièce exigée d'un véhicule ne suffit pas. */
export type VehicleDocumentProblemKind = 'MISSING' | 'REJECTED' | 'EXPIRED' | 'NO_EXPIRY' | 'PENDING';

/** État publié d'un défaut de pièce (contrat d'API) : une pièce sans date d'expiration exigée compte comme manquante. */
export type VehicleDocumentState = 'MISSING' | 'EXPIRED' | 'REJECTED' | 'PENDING';

export const documentStateOf = (kind: VehicleDocumentProblemKind): VehicleDocumentState => (kind === 'NO_EXPIRY' ? 'MISSING' : kind);

export interface VehicleDocumentProblem {
  type: DocumentType;
  kind: VehicleDocumentProblemKind;
  /** Date à partir de laquelle ce défaut existe, quand on la connaît (échéance, dépôt de la pièce), sinon vide. */
  since: Date | null;
}

/**
 * Défauts des pièces exigées d'un véhicule, ou liste vide : LA règle, partagée par les messages (`vehicleDocumentIssues`),
 * la publication, les rappels et la file « véhicules bloqués » du back-office.
 * Chaque pièce exigée doit être rattachée à CE véhicule, vérifiée (examinée par un agent), non refusée, non expirée,
 * et datée si la politique l'exige. Plusieurs pièces du même type : la meilleure compte (un renouvellement remplace l'ancienne).
 */
export function vehicleDocumentProblems(
  vehicle: { id: string },
  documents: readonly (RequirementDoc & { createdAt?: Date })[],
  req: DocumentRequirements,
  now: Date = new Date(),
): VehicleDocumentProblem[] {
  const problems: VehicleDocumentProblem[] = [];
  const mine = documents.filter((d) => d.vehicleId === vehicle.id);
  const latest = (docs: readonly { createdAt?: Date }[]) => docs.reduce<Date | null>((acc, d) => (d.createdAt && (!acc || d.createdAt > acc) ? d.createdAt : acc), null);
  for (const type of req.vehicle) {
    const ofType = mine.filter((d) => d.type === type);
    if (!ofType.length) {
      problems.push({ type, kind: 'MISSING', since: null });
      continue;
    }
    const usable = ofType.filter((d) => d.status !== VerificationStatus.REJECTED);
    if (!usable.length) {
      problems.push({ type, kind: 'REJECTED', since: latest(ofType) });
      continue;
    }
    const notExpired = usable.filter((d) => !d.expiresAt || d.expiresAt > now);
    if (!notExpired.length) {
      const expiry = usable.reduce<Date | null>((acc, d) => (d.expiresAt && (!acc || d.expiresAt > acc) ? d.expiresAt : acc), null);
      problems.push({ type, kind: 'EXPIRED', since: expiry });
      continue;
    }
    const dated = notExpired.filter((d) => d.expiresAt || !req.expiryRequired.includes(type));
    if (!dated.length) {
      problems.push({ type, kind: 'NO_EXPIRY', since: latest(notExpired) });
      continue;
    }
    if (!dated.some((d) => d.status === VerificationStatus.VERIFIED)) {
      problems.push({ type, kind: 'PENDING', since: latest(dated) });
    }
  }
  return problems;
}

const PROBLEM_TEXT: Record<VehicleDocumentProblemKind, string> = {
  MISSING: 'manquante',
  REJECTED: 'refusée, à remplacer',
  EXPIRED: 'expirée',
  NO_EXPIRY: "sans date d'expiration",
  PENDING: 'en attente de vérification',
};

/** Raisons (français) pour lesquelles un véhicule ne peut pas servir à publier, ou liste vide. */
export function vehicleDocumentIssues(
  vehicle: { id: string; plate: string },
  documents: readonly RequirementDoc[],
  req: DocumentRequirements,
  now: Date = new Date(),
): string[] {
  return vehicleDocumentProblems(vehicle, documents, req, now).map(
    (p) => `Véhicule ${vehicle.plate} : ${documentLabel(p.type)} (${p.type}) ${PROBLEM_TEXT[p.kind]}`,
  );
}
