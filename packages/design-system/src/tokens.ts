/**
 * Tokens du design system unique de Covoiturage Bénin.
 *
 * Référence visuelle : Omarchy, mode clair (palette Flexoki Light, titres Geist, corps JetBrains Mono, géométrie carrée,
 * un seul accent bleu). Cette base vient de la spécification « Flexoki » ; les deux autres spécifications (palette bleu-gris
 * « Inter » et palette « canvas ») y apportent seulement ce que la référence ne couvre pas : tailles tactiles, échelle
 * d'affichage, couches z, ombres de superposition, cartographie, mouvement détaillé, états métier.
 * En cas de conflit de valeur, la référence l'emporte (voir docs/design-system/FUSION.md).
 *
 * Module neutre : aucune dépendance DOM ni React Native.
 */

/** Palette de base Flexoki Light (valeurs brutes ; les composants utilisent les rôles sémantiques ci-dessous). */
export const palette = {
  paper: '#FFFCF0',
  ink: '#100F0F',
  blue: '#205EA6',
  selection: '#CECDC3',
  muted: '#B7B5AC',
  creamDark: '#F2EFE4',
  creamDeeper: '#E5E2D8',
  inkMuted: '#575653',
  inkSoft: '#878580',
  blueBright: '#4385BE',
  red: '#D14D41',
  orange: '#D0772B',
  /** Orange foncé (Flexoki 600) : seule variante assez contrastée (4,69:1 sur le fond) pour un petit texte d'accent. */
  orangeDeep: '#BC5215',
  yellow: '#D0A215',
  green: '#879A39',
  cyan: '#3AA99F',
  brown: '#683B15',
} as const;

export const colors = {
  base: palette,

  bg: '#FFFCF0',
  bgSubtle: '#F2EFE4',
  surface: '#FFFCF0',
  surfaceRaised: '#FFFFFF',
  surfaceMuted: '#E5E2D8',
  /** Bandeau exceptionnel ou pied de page sombre (apport de la spécification « canvas »). */
  surfaceInverse: '#100F0F',

  text: '#100F0F',
  textSecondary: '#403E3C',
  textMuted: '#575653',
  textDisabled: '#878580',
  textOnInverse: '#FFFCF0',

  border: '#D6D3C8',
  borderStrong: '#A8A59B',
  /**
   * Bordure d'un contrôle de saisie. Les spécifications demandent à la fois « bordure forte #A8A59B » et un contraste
   * d'au moins 3:1 pour les contrôles ; #A8A59B n'atteint que 2,4:1. #878580 (palette Flexoki) atteint 3,59:1.
   */
  borderControl: '#878580',

  accent: '#205EA6',
  accentHover: '#17477F',
  accentPressed: '#12365F',
  accentSoft: '#E4EFFB',
  onAccent: '#FFFFFF',
  /** Accent éditorial peu fréquent, jamais pour encoder un statut critique. Texte seulement sur `bg` ou `surfaceRaised` (4,7:1 et plus) ; sur `bgSubtle` (4,2:1), grand texte ou décor. */
  accentWarm: '#BC5215',

  focusRing: '#205EA6',
  overlay: 'rgba(16, 15, 15, 0.42)',

  status: {
    success: { text: '#48631F', bg: '#E8EEDC', source: '#879A39' },
    warning: { text: '#805B00', bg: '#FFF0C2', source: '#D0A215' },
    danger: { text: '#A22E27', bg: '#FCE7E3', source: '#D14D41' },
    info: { text: '#205EA6', bg: '#E4EFFB', source: '#205EA6' },
    neutral: { text: '#403E3C', bg: '#F2EFE4', source: '#878580' },
  },
} as const;

export const typography = {
  fontFamily: {
    heading: '"Geist Variable", "Geist", ui-sans-serif, system-ui, sans-serif',
    body: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace',
    mono: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace',
    /**
     * Rôle ajouté pour les longs textes de lecture (textes juridiques, aide) : la spécification « canvas » demande une
     * sans-serif pour la lecture prolongée. N'est pas utilisé pour l'interface courante, qui reste en monospace.
     */
    reading: '"Geist Variable", "Geist", ui-sans-serif, system-ui, sans-serif',
  },
  /** Noms de familles chargées nativement (expo-font) et leurs repli système. */
  native: {
    heading: 'Geist_600SemiBold',
    headingBold: 'Geist_700Bold',
    body: 'JetBrainsMono_400Regular',
    bodyMedium: 'JetBrainsMono_500Medium',
    bodyBold: 'JetBrainsMono_700Bold',
    reading: 'Geist_400Regular',
    fallbackHeading: 'System',
    fallbackBody: 'monospace',
  },
  /** Tailles de rôle (px web / sp natif). */
  size: {
    caption: 12,
    label: 13,
    bodySmall: 14,
    body: 16,
    bodyLarge: 18,
    h6: 18,
    h5: 20,
    h4: 24,
    h3: 30,
    h2: 38,
    h1Min: 40,
    h1Max: 64,
    numericXL: 28,
    displayLg: 52,
    displayXl: 64,
  },
  /** Échelle brute (apport de la spécification « Inter ») : utilisable pour des cas hors rôles. */
  scale: { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 28, '4xl': 32, '5xl': 40, '6xl': 48, display: 64 },
  /** Tailles natives des titres (écran plus étroit) ; le corps reste à 16 sp pour la lisibilité. */
  mobile: { screenTitle: 28, sectionTitle: 22, componentTitle: 18, h1: 36, h2: 32, h3: 28, body: 16, secondary: 14, fieldLabel: 14, meta: 12 },
  lineHeight: { tight: 1.12, heading: 1.2, subheading: 1.24, body: 1.6, relaxed: 1.55 },
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700' },
  letterSpacing: { meta: '0.06em', metaMax: '0.12em' },
} as const;

/** Base de 4 px ; les mêmes nombres servent d'unités logiques côté natif. */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
  24: 96,
  30: 120,
  32: 128,
} as const;

export const layout = {
  containerMax: 1280,
  containerEditorialMax: 1200,
  containerSearchMax: 1360,
  readingMax: 768,
  gutterMin: 16,
  gutterMax: 48,
  gridGap: { wide: 24, tablet: 20, compact: 16 },
  columns: { wide: 12, tablet: 8, compact: 4 },
  mobileGutter: 16,
  /** Marges latérales de la spécification « canvas » (grand écran, tablette, mobile). Le web utilise la gouttière fluide ci-dessus. */
  margin: { wide: 64, tablet: 32, compact: 20 },
  sectionSpace: { editorialMin: 64, editorialMax: 128, productMin: 32, productMax: 72 },
} as const;

/** Géométrie carrée par défaut ; les rayons sont des exceptions contrôlées. */
export const radius = {
  none: 0,
  sm: 2,
  control: 4,
  md: 6,
  /** Plafond des grands panneaux (feuilles basses, modales) : la référence reste carrée. */
  lg: 8,
  pill: 999,
} as const;

export const border = { width: 1, widthStrong: 1.5 } as const;

/** Aucune ombre par défaut ; les ombres servent seulement aux superpositions. */
export const shadow = {
  none: 'none',
  sm: '0 2px 8px rgba(16, 15, 15, 0.07)',
  popover: '0 8px 24px rgba(16, 15, 15, 0.1)',
  modal: '0 12px 32px rgba(16, 15, 15, 0.12)',
  sheet: '0 -8px 28px rgba(16, 15, 15, 0.12)',
} as const;

export const controlSize = {
  minTapTarget: 44,
  /** Cible tactile native recommandée (dp). */
  nativeTapTarget: 48,
  buttonSm: 36,
  buttonMd: 44,
  buttonLg: 48,
  inputMd: 48,
  inputLg: 52,
  nativeButton: 52,
  nativeInput: 52,
} as const;

export const breakpoints = { sm: 640, md: 768, lg: 1024, xl: 1280, xxl: 1440 } as const;

export const zIndex = { base: 0, sticky: 10, header: 20, mapControls: 25, dropdown: 30, overlay: 40, dialog: 50, toast: 60, emergency: 70 } as const;

export type ColorToken = Exclude<keyof typeof colors, 'base' | 'status'>;
export type SpacingToken = keyof typeof spacing;
export type StatusTone = keyof typeof colors.status;
