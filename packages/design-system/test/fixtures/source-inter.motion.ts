export const motion = {
  duration: {
    instant: 0,
    fast: 140,
    normal: 220,
    expand: 240,
    revealSmall: 380,
    reveal: 500,
    maximumStagger: 280,
  },
  easing: {
    standard: "cubic-bezier(0.2, 0.7, 0.2, 1)",
    enter: "cubic-bezier(0.16, 1, 0.3, 1)",
    exit: "cubic-bezier(0.4, 0, 1, 1)",
  },
  reveal: {
    distanceY: 18,
    smallDistanceY: 10,
    threshold: 0.14,
    rootMargin: "0px 0px -8% 0px",
    staggerStep: 72,
    maxStagger: 280,
  },
  press: {
    scale: 0.985,
    duration: 120,
  },
} as const;

export function getStaggerDelay(index: number, step = motion.reveal.staggerStep): number {
  if (!Number.isFinite(index) || index < 0) return 0;
  return Math.min(Math.floor(index) * step, motion.reveal.maxStagger);
}
