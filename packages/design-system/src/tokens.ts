/**
 * Tokens du design system unique de YENAWA (anciennement « Covoiturage Bénin »).
 *
 * Direction visuelle « sobre et professionnelle » : fond blanc, bleu de marque #1647C0 pour l'action, vert pour une
 * validation réussie, rouge pour une erreur, ambre pour une attente ; police Inter ; icônes Lucide (traits fins) ;
 * angles légèrement arrondis (contrôles 10 px, cartes 12 px) ; aucune ombre par défaut.
 * Elle remplace la référence précédente (Omarchy / Flexoki Light, géométrie carrée, Geist + JetBrains Mono) : aucun token n'a
 * été supprimé, seules les valeurs ont changé (les valeurs d'origine sont documentées dans src/legacy.ts).
 *
 * Module neutre : aucune dépendance DOM ni React Native.
 */

/** Palette de base Flexoki Light : conservée seulement comme référence historique (non dépréciée côté code, plus utilisée par l'interface). */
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

  bg: '#FFFFFF',
  bgSubtle: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceMuted: '#E9EEF5',
  /** Bandeau exceptionnel ou pied de page sombre. */
  surfaceInverse: '#0B1B33',

  text: '#0B1B33',
  textSecondary: '#33445C',
  textMuted: '#5B6B82',
  textDisabled: '#8A97AB',
  textOnInverse: '#FFFFFF',

  border: '#E3E8EF',
  borderStrong: '#B8C2D1',
  /** Bordure d'un contrôle de saisie : 3,52:1 sur blanc (WCAG 1.4.11 exige 3:1). */
  borderControl: '#7A8AA0',

  /** Bleu de marque YENAWA (relevé sur la carte de marque : #1647C0). 7,79:1 sur blanc. */
  accent: '#1647C0',
  accentHover: '#113A9F',
  accentPressed: '#0D2E80',
  accentSoft: '#EAF0FF',
  onAccent: '#FFFFFF',
  /** Accent éditorial peu fréquent, jamais pour encoder un statut critique (5,02:1 sur blanc). */
  accentWarm: '#B45309',

  focusRing: '#1647C0',
  overlay: 'rgba(11, 27, 51, 0.42)',

  status: {
    success: { text: '#137A3A', bg: '#E6F6EC', source: '#16A34A' },
    warning: { text: '#8A5100', bg: '#FFF4DB', source: '#D97706' },
    danger: { text: '#B42318', bg: '#FEECEA', source: '#DC2626' },
    info: { text: '#1647C0', bg: '#EAF0FF', source: '#1647C0' },
    neutral: { text: '#33445C', bg: '#EEF1F6', source: '#8A97AB' },
  },
} as const;

export const typography = {
  fontFamily: {
    heading: '"Inter Variable", "Inter", ui-sans-serif, system-ui, sans-serif',
    body: '"Inter Variable", "Inter", ui-sans-serif, system-ui, sans-serif',
    /** Chiffres et codes : monospace système (aucune police de données supplémentaire à charger). */
    mono: 'ui-monospace, SFMono-Regular, Consolas, monospace',
    /** Longs textes de lecture (textes juridiques, aide). */
    reading: '"Inter Variable", "Inter", ui-sans-serif, system-ui, sans-serif',
  },
  /** Noms de familles chargées nativement (expo-font) et leurs repli système. */
  native: {
    heading: 'Inter_600SemiBold',
    headingBold: 'Inter_700Bold',
    body: 'Inter_400Regular',
    bodyMedium: 'Inter_500Medium',
    bodyBold: 'Inter_600SemiBold',
    reading: 'Inter_400Regular',
    fallbackHeading: 'System',
    fallbackBody: 'System',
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

/** Angles légèrement arrondis : contrôles 10 px, cartes 12 px, grands panneaux 16 px, pastilles complètes. */
export const radius = {
  none: 0,
  sm: 6,
  control: 10,
  md: 12,
  /** Cartes, bandeaux et blocs d'information. */
  card: 12,
  /** Grands panneaux (feuilles basses, modales). */
  lg: 16,
  pill: 999,
} as const;

export const border = { width: 1, widthStrong: 1.5 } as const;

/** Aucune ombre par défaut ; les ombres servent seulement aux superpositions, toujours très légères. */
export const shadow = {
  none: 'none',
  sm: '0 1px 2px rgba(11, 27, 51, 0.08)',
  popover: '0 8px 24px rgba(11, 27, 51, 0.1)',
  modal: '0 12px 32px rgba(11, 27, 51, 0.12)',
  sheet: '0 -8px 28px rgba(11, 27, 51, 0.12)',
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
