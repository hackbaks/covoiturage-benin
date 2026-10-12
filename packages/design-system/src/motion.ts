/**
 * Contrat de mouvement partagé Web / mobile. Valeurs de la référence (spécification « Flexoki ») ; les noms et durées
 * propres à la spécification « Inter » sont conservés comme compléments (expand, revealSmall, press, exit).
 * Périmètre : révélation au défilement des pages éditoriales uniquement. Jamais sur les écrans transactionnels.
 */
export const motion = {
  duration: {
    instant: 0,
    fast: 140,
    base: 220,
    /** Alias de `base` (spécification « Inter »). */
    normal: 220,
    expand: 240,
    revealSmall: 380,
    reveal: 480,
    revealSlow: 600,
  },
  distance: { reveal: 18, revealSmall: 10 },
  stagger: 55,
  staggerMax: 280,
  viewport: { amount: 0.18, margin: '0px 0px -8% 0px' },
  easing: {
    standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
    standardPoints: [0.22, 1, 0.36, 1] as const,
    enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
  },
  press: { scale: 0.985, duration: 120 },
} as const;

/** Retard d'un élément dans un groupe : `index × pas`, plafonné pour ne jamais ajouter d'attente perceptible. */
export function getStaggerDelay(index: number, step: number = motion.stagger): number {
  if (!Number.isFinite(index) || index < 0) return 0;
  return Math.min(Math.floor(index) * step, motion.staggerMax);
}

/** Retard sûr pour un composant : fini, positif, plafonné. */
export function clampDelay(delay: number): number {
  return Number.isFinite(delay) ? Math.max(0, Math.min(delay, motion.staggerMax)) : 0;
}
