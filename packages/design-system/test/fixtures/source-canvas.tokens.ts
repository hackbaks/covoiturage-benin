/**
 * Valeurs de la spécification « canvas » (design/DESIGN_SYSTEM_COVOITURAGE_BENIN.md), recopiées telles quelles :
 * §14 (tokens TypeScript) et les tableaux des §4, §5, §6 et §7. Sert de référence au test de non-régression.
 */
export const colors = {
  canvas: '#F7F7F4',
  surface: '#FFFFFF',
  surfaceSubtle: '#F0F1ED',
  surfaceInverse: '#17202E',
  textPrimary: '#171B22',
  textSecondary: '#596170',
  textTertiary: '#747D8A',
  borderSubtle: '#E4E6E8',
  borderStrong: '#C8CDD4',
  brandPrimary: '#244EDB',
  brandPrimaryHover: '#1E40B8',
  brandPrimarySoft: '#EAF0FF',
  accentWarm: '#C65A2E',
  success: '#216B50',
  successSoft: '#E9F6F0',
  warning: '#885500',
  warningSoft: '#FFF3D6',
  danger: '#B4232B',
  dangerSoft: '#FFF0F0',
  focusRing: '#244EDB',
} as const;

export const spacing = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64, 20: 80, 24: 96, 32: 128 } as const;

export const radii = { xs: 4, sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const motion = { revealDurationMs: 560, revealDistancePx: 18, revealEasing: 'cubic-bezier(0.22, 1, 0.36, 1)', staggerMs: 64 } as const;

/** §5 : échelle web, taille en px. */
export const typography = {
  'display-xl': 64,
  'display-lg': 52,
  h1: 40,
  h2: 32,
  h3: 24,
  h4: 20,
  'body-lg': 18,
  body: 16,
  'body-sm': 14,
  label: 13,
  meta: 12,
  'mono-sm': 12,
} as const;

/** §6 : bordures et ombres. */
export const borderWidth = { default: 1, strong: 1.5 } as const;
export const shadows = {
  popover: '0 8px 24px rgba(23, 27, 34, 0.10)',
  sheet: '0 -8px 28px rgba(23, 27, 34, 0.12)',
} as const;

/** §6 et §7 : largeurs de contenu, marges latérales et points de rupture. */
export const layout = {
  contentEditorial: 1200,
  contentSearch: 1360,
  marginWide: 64,
  marginTablet: 32,
  marginCompact: 20,
  gutterWide: 24,
  gutterTablet: 20,
  gutterCompact: 16,
  breakpoint2xl: 1440,
} as const;
