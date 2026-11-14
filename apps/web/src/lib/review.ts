import type { TripReviewInput } from './api-types';

export type Criterion = 'punctuality' | 'respect' | 'commitment' | 'communication' | 'tripQuality' | 'driving';

/** Critères de FEATURES.md § 4.1 ; la conduite n'est évaluée que par un passager (mêmes termes que le mobile). */
export function criteriaFor(isDriver: boolean): { key: Criterion; label: string }[] {
  const base: { key: Criterion; label: string }[] = [
    { key: 'punctuality', label: 'Ponctualité' },
    { key: 'respect', label: 'Comportement' },
    { key: 'commitment', label: 'Respect des engagements' },
    { key: 'communication', label: 'Communication' },
    { key: 'tripQuality', label: 'Qualité du trajet' },
  ];
  return isDriver ? base : [...base, { key: 'driving', label: 'Conduite' }];
}

export const STARS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n} ★` }));

export type ReviewCheck = { ok: true; input: TripReviewInput } | { ok: false; error: string };

/** Note globale obligatoire ; les critères non renseignés (0) sont omis ; commentaire vide omis. */
export function reviewInput(rating: number, scores: Partial<Record<Criterion, number>>, comment: string): ReviewCheck {
  if (!rating) return { ok: false, error: 'Choisis une note globale.' };
  const given = Object.fromEntries(Object.entries(scores).filter(([, v]) => typeof v === 'number' && v >= 1 && v <= 5));
  return { ok: true, input: { rating, ...given, comment: comment.trim() || undefined } as TripReviewInput };
}
