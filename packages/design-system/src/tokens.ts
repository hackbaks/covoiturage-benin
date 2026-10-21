/**
 * Tokens du design system unique de Covoiturage Bénin.
 *
 * Référence visuelle (décision du propriétaire du produit, voir docs/design-system/FUSION.md) : palette et style issus des
 * maquettes Figma de l'étape 8 : fond rosé très clair, surfaces blanches à fine bordure, bleu profond d'action, orange
 * « brique » pour l'attention, rouge pour l'erreur ; corps en police à empattements (Source Serif 4), titres en Geist gras,
 * étiquettes « eyebrow » en majuscules espacées, une seule ombre (en-tête). Elle remplace Omarchy / Flexoki Light.
 * Les spécifications d'origine (Flexoki, « Inter », « canvas ») continuent d'apporter tailles tactiles, échelle d'affichage,
 * couches z, ombres de superposition, cartographie, mouvement détaillé, états métier ; leurs tokens restent tous
 * présents ou mis en correspondance (src/legacy.ts).
 *
 * Module neutre : aucune dépendance DOM ni React Native.
 */

/**
 * Palette de base : valeurs Flexoki d'origine (conservées, jamais supprimées) puis valeurs brutes des maquettes Figma de
 * l'étape 8. Les composants utilisent les rôles sémantiques ci-dessous, pas ces valeurs.
 */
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
  // ---- Maquettes Figma de l'étape 8 ----
  /** Fond de page rosé très clair. */
  rose: '#FDF8F7',
  /** Bleu profond d'action. */
  navy: '#004686',
  /** Orange « brique » d'attention. */
  brick: '#A14000',
  brickSoft: '#FFDBCC',
  /** Texte sur `brickSoft`. */
  brickInk: '#351000',
  /** Orange vif décoratif (remplissage de barre de progression) : 2,3:1 sur le fond, jamais pour du texte. */
  brickVivid: '#FF8445',
  error: '#BA1A1A',
  errorSoft: '#FFDAD6',
  /** Texte sur `errorSoft`. */
  errorInk: '#93000A',
} as const;

export const colors = {
  base: palette,

  /** Fond de page (Figma `#FDF8F7`). */
  bg: '#FDF8F7',
  /** Surface atténuée (Figma `#F7F2F2`) : sections alternées, boutons secondaires. */
  bgSubtle: '#F7F2F2',
  /** Surface (Figma `#F2EDEC`) : panneaux sur le fond, repos des puces. */
  surface: '#F2EDEC',
  /** Surface élevée : champs de saisie et cartes, blanc à fine bordure. */
  surfaceRaised: '#FFFFFF',
  /** Surface forte (Figma `#ECE7E6`) : zones inactives, état désactivé. */
  surfaceMuted: '#ECE7E6',
  /** Bandeau exceptionnel ou pied de page sombre (apport de la spécification « canvas »), dérivé : surface inverse Material 3. */
  surfaceInverse: '#313030',

  text: '#1C1B1B',
  /** Figma : texte secondaire et texte discret partagent `#424751` (8,9:1 sur le fond, 7,6:1 sur la surface forte). */
  textSecondary: '#424751',
  textMuted: '#424751',
  /** Dérivé (« outline » Material 3). États désactivés uniquement : 4,3:1 sur le fond, exempté de l'exigence de contraste. */
  textDisabled: '#727783',
  textOnInverse: '#F4EFEF',

  /** Dérivé : « outline-variant » Material 3 teinté bleu. Séparateur décoratif (1,6:1) : n'est jamais la seule marque d'un champ. */
  border: '#C2C6D3',
  /** Dérivé : bordure dense (tableaux). Reste sous 3:1 par construction ; ne pas l'utiliser pour un champ. */
  borderStrong: '#A3A7B4',
  /** Bordure d'un contrôle de saisie (dérivé, « outline » Material 3) : 4,3:1 sur le fond, 3,7:1 sur la surface forte (WCAG 1.4.11 : 3:1). */
  borderControl: '#727783',

  /** Bleu profond d'action (Figma `#004686`). */
  accent: '#004686',
  /** Dérivés plus foncés ; texte blanc dessus à 11,3:1 et 14,3:1. */
  accentHover: '#003A73',
  accentPressed: '#002A57',
  /** Fond doux de l'action (dérivé, conteneur primaire Material 3). */
  accentSoft: '#D8E2FF',
  onAccent: '#FFFFFF',
  /**
   * Orange « brique » d'attention (Figma `#A14000`). Texte lisible sur le fond (6,1:1), le blanc (6,5:1), toutes les surfaces
   * (5,3:1 au minimum) et sur `accentWarmSoft` (5,0:1). Pas un statut critique.
   */
  accentWarm: '#A14000',
  /** Fond clair de l'orange (Figma `#FFDBCC`). */
  accentWarmSoft: '#FFDBCC',
  /** Texte sur `accentWarmSoft` (Figma `#351000`, 13,3:1) : à préférer à `accentWarm` pour le petit texte sur ce fond. */
  onAccentWarmSoft: '#351000',
  /** Orange vif décoratif (Figma `#FF8445`) : remplissage de barre de progression, illustration. 2,3:1 sur le fond : jamais pour du texte. */
  accentWarmVivid: '#FF8445',

  /** Erreur (Figma `#BA1A1A`) : texte (6,1:1 sur le fond) ou remplissage sous `onError` (6,5:1). */
  error: '#BA1A1A',
  errorSoft: '#FFDAD6',
  /** Texte sur `errorSoft` (Figma `#93000A`, 7,2:1). */
  onErrorSoft: '#93000A',
  onError: '#FFFFFF',

  focusRing: '#004686',
  overlay: 'rgba(28, 27, 27, 0.42)',

  status: {
    success: { text: '#1B5E32', bg: '#D7F0DC', source: '#2E7D32' },
    warning: { text: '#7D3200', bg: '#FFDBCC', source: '#A14000' },
    danger: { text: '#93000A', bg: '#FFDAD6', source: '#BA1A1A' },
    info: { text: '#004686', bg: '#D8E2FF', source: '#004686' },
    neutral: { text: '#424751', bg: '#ECE7E6', source: '#727783' },
  },
} as const;

export const typography = {
  fontFamily: {
    heading: '"Geist Variable", "Geist", ui-sans-serif, system-ui, sans-serif',
    /** Corps de texte et interface : police à empattements (maquettes Figma de l'étape 8). */
    body: '"Source Serif 4 Variable", "Source Serif 4", ui-serif, Georgia, "Times New Roman", serif',
    /** JetBrains Mono reste définie (jamais supprimée) mais n'est plus la police du corps. */
    mono: '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace',
    /** Longs textes de lecture (textes juridiques, aide) : la police du corps, à empattements. */
    reading: '"Source Serif 4 Variable", "Source Serif 4", ui-serif, Georgia, "Times New Roman", serif',
    /** Chiffres et montants de données : Geist, avec chiffres tabulaires (`font-variant-numeric: tabular-nums`). */
    numeric: '"Geist Variable", "Geist", ui-sans-serif, system-ui, sans-serif',
    /** Étiquettes « eyebrow » : Geist, comme les titres. */
    eyebrow: '"Geist Variable", "Geist", ui-sans-serif, system-ui, sans-serif',
  },
  /** Noms de familles chargées nativement (expo-font) et leurs repli système. */
  native: {
    heading: 'Geist_600SemiBold',
    headingBold: 'Geist_700Bold',
    body: 'SourceSerif4_400Regular',
    bodyMedium: 'SourceSerif4_500Medium',
    bodyBold: 'SourceSerif4_700Bold',
    reading: 'SourceSerif4_400Regular',
    numeric: 'Geist_500Medium',
    eyebrow: 'Geist_600SemiBold',
    mono: 'JetBrainsMono_400Regular',
    monoMedium: 'JetBrainsMono_500Medium',
    monoBold: 'JetBrainsMono_700Bold',
    fallbackHeading: 'System',
    fallbackBody: 'monospace',
    fallbackSerif: 'serif',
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
    /** Étiquette « eyebrow » : 10 à 11 px, 11 par défaut. */
    eyebrow: 11,
    eyebrowMin: 10,
    displayLg: 52,
    displayXl: 64,
  },
  /** Échelle brute (apport de la spécification « Inter ») : utilisable pour des cas hors rôles. */
  scale: { xs: 12, sm: 14, base: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 28, '4xl': 32, '5xl': 40, '6xl': 48, display: 64 },
  /** Tailles natives des titres (écran plus étroit) ; le corps reste à 16 sp pour la lisibilité. */
  mobile: { screenTitle: 28, sectionTitle: 22, componentTitle: 18, h1: 36, h2: 32, h3: 28, body: 16, secondary: 14, fieldLabel: 14, meta: 12 },
  lineHeight: { tight: 1.12, heading: 1.2, subheading: 1.24, body: 1.6, relaxed: 1.55 },
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700' },
  letterSpacing: { meta: '0.06em', metaMax: '0.12em', eyebrow: '0.08em' },
  /**
   * Rôle « eyebrow » : petite étiquette au-dessus d'un titre ou d'un groupe (« TRAJET DU JOUR »). Seul rôle où les majuscules
   * sont autorisées ; les titres restent sans majuscules. Couleur : texte discret (`textMuted`), ≥ 4,5:1 sur toutes les surfaces.
   */
  eyebrow: { size: 11, lineHeight: 1.3, weight: '600', letterSpacing: '0.08em', textTransform: 'uppercase' },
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

/**
 * Aucune ombre par défaut. `header` (très légère) est réservée à l'en-tête et à la barre d'onglets ; `popover`, `modal`,
 * `sheet` servent seulement aux superpositions. Aucune autre ombre n'est autorisée ; ni flou, ni dégradé.
 */
export const shadow = {
  none: 'none',
  header: '0 1px 3px rgba(28, 27, 27, 0.06)',
  sm: '0 2px 8px rgba(28, 27, 27, 0.07)',
  popover: '0 8px 24px rgba(28, 27, 27, 0.1)',
  modal: '0 12px 32px rgba(28, 27, 27, 0.12)',
  sheet: '0 -8px 28px rgba(28, 27, 27, 0.12)',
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
