/** Longueurs de motif exigées par l'API selon l'action (voir les DTO : `MinLength`, `MaxLength`). */
export const REASON_RULES = {
  /** Remboursement manuel, gel de reversement, refus d'identité ou de véhicule. */
  default: { min: 3, max: 500 },
  /** Suppression d'une évaluation (API : 5 à 300 caractères). */
  review: { min: 5, max: 300 },
  /** Remboursement manuel (API : 3 à 300 caractères). */
  refund: { min: 3, max: 300 },
} as const;

export type ReasonRule = { min: number; max: number };

/** Renvoie un message d'erreur lisible, ou `null` si le motif est acceptable. Le motif est rogné avant contrôle. */
export function validateReason(reason: string | null | undefined, rule: ReasonRule = REASON_RULES.default): string | null {
  const text = (reason ?? '').trim();
  if (!text) return 'Un motif est obligatoire.';
  if (text.length < rule.min) return `Le motif doit contenir au moins ${rule.min} caractères.`;
  if (text.length > rule.max) return `Le motif ne peut pas dépasser ${rule.max} caractères.`;
  return null;
}

/** Lit un motif dans un formulaire ; lève une erreur lisible si le motif est refusé. */
export function readReason(form: FormData, rule: ReasonRule = REASON_RULES.default, field = 'reason'): string {
  const reason = String(form.get(field) ?? '').trim();
  const error = validateReason(reason, rule);
  if (error) throw new Error(error);
  return reason;
}
