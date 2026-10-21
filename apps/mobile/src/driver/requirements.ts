import type { RequiredDocuments } from '../api/stage8-driver';
import type { DocumentType } from '../api/types';
import { DOCUMENT_LABELS } from '../lib/format';

export interface RequirementLine {
  type: DocumentType;
  label: string;
  /** La date d'expiration est obligatoire pour cette pièce. */
  expiryRequired: boolean;
}

export interface RequirementGroup {
  key: 'driver' | 'vehicle';
  title: string;
  lines: RequirementLine[];
}

/**
 * Pièces exigées avant la candidature, par groupe (conducteur, puis véhicule). Les groupes vides sont omis ;
 * le numéro de version de la politique n'est jamais affiché.
 */
export function requirementGroups(req: Pick<RequiredDocuments, 'driver' | 'vehicle' | 'expiryRequired'>): RequirementGroup[] {
  const lines = (types: readonly DocumentType[]): RequirementLine[] =>
    types.map((type) => ({ type, label: DOCUMENT_LABELS[type] ?? type, expiryRequired: req.expiryRequired.includes(type) }));
  const groups: RequirementGroup[] = [
    { key: 'driver', title: 'Pour toi', lines: lines(req.driver) },
    { key: 'vehicle', title: 'Pour chaque véhicule', lines: lines(req.vehicle) },
  ];
  return groups.filter((g) => g.lines.length > 0);
}
