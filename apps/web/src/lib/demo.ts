/** Bannière « démonstration » : activée par NEXT_PUBLIC_DEMO_MODE=1 (par défaut en développement seulement), comme sur le mobile. */
export const demoMode = (env: { NEXT_PUBLIC_DEMO_MODE?: string; NODE_ENV?: string } = process.env): boolean =>
  env.NEXT_PUBLIC_DEMO_MODE ? env.NEXT_PUBLIC_DEMO_MODE === '1' : env.NODE_ENV === 'development';
