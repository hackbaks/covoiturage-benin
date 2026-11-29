import { border, breakpoints, colors, controlSize, layout, palette, radius, shadow, spacing, typography, zIndex } from './tokens';
import { mapPalette } from './maps';
import { motion } from './motion';

/**
 * Correspondance entre chaque token des trois spécifications d'origine et le token unifié.
 * C'est le garde-fou « aucune régression » : un token d'origine sans correspondance fait échouer test/no-regression.test.ts.
 *
 * Systèmes d'origine :
 *  - « inter »   : palette bleu-gris, police Inter, rayons de 4 à 20 px (zip « covoiturage-benin-design-system »)
 *  - « flexoki » : référence Omarchy mode clair, Geist + JetBrains Mono, géométrie carrée (zip « covoiturage-design-system »)
 *  - « canvas »  : document DESIGN_SYSTEM_COVOITURAGE_BENIN.md (palette canvas, Geist + monospace pour les métadonnées)
 * Les chemins sont relatifs aux exports de tokens (ex. `colors.status.success.text`).
 */
export type LegacySystem = 'inter' | 'flexoki' | 'canvas';

const roots = { colors, palette, typography, spacing, layout, radius, border, shadow, controlSize, breakpoints, zIndex, motion, mapPalette } as const;

/** Résout un chemin du type `colors.status.success.text`. Renvoie `undefined` si le chemin n'existe pas. */
export function resolveUnified(path: string): unknown {
  const [root, ...rest] = path.split('.');
  let node: unknown = (roots as Record<string, unknown>)[root];
  for (const key of rest) {
    if (node === null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

type Table = Record<string, string>;
const same = (root: string, keys: string[]): Table => Object.fromEntries(keys.map((k) => [k, `${root}.${k}`]));

// ------------------------------------------------------------------ « inter »
export const legacyInter = {
  colors: {
    canvas: 'colors.bg', surface: 'colors.surface', surfaceSubtle: 'colors.bgSubtle', surfaceSunken: 'colors.surfaceMuted',
    textPrimary: 'colors.text', textSecondary: 'colors.textSecondary', textTertiary: 'colors.textMuted',
    border: 'colors.border', borderStrong: 'colors.borderStrong',
    brandPrimary: 'colors.accent', brandHover: 'colors.accentHover', brandPressed: 'colors.accentPressed', brandSoft: 'colors.accentSoft', onBrand: 'colors.onAccent',
    success: 'colors.status.success.text', successSoft: 'colors.status.success.bg',
    warning: 'colors.status.warning.text', warningSoft: 'colors.status.warning.bg',
    danger: 'colors.status.danger.text', dangerSoft: 'colors.status.danger.bg',
    info: 'colors.status.info.text', infoSoft: 'colors.status.info.bg',
    focusRing: 'colors.focusRing', overlay: 'colors.overlay',
  } as Table,
  fontFamily: { sans: 'typography.fontFamily.body', mono: 'typography.fontFamily.mono' } as Table,
  fontSize: same('typography.scale', ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', 'display']),
  lineHeight: same('typography.lineHeight', ['tight', 'heading', 'subheading', 'body', 'relaxed']),
  weight: same('typography.weight', ['regular', 'medium', 'semibold', 'bold']),
  spacing: same('spacing', Object.keys(spacing)),
  radius: { xs: 'radius.sm', sm: 'radius.control', md: 'radius.md', lg: 'radius.lg', xl: 'radius.lg', pill: 'radius.pill' } as Table,
  controlSize: same('controlSize', ['minTapTarget', 'buttonSm', 'buttonMd', 'buttonLg', 'inputMd', 'inputLg']),
  breakpoints: same('breakpoints', ['sm', 'md', 'lg', 'xl', 'xxl']),
  zIndex: same('zIndex', Object.keys(zIndex)),
  motionDuration: {
    instant: 'motion.duration.instant', fast: 'motion.duration.fast', normal: 'motion.duration.normal', expand: 'motion.duration.expand',
    revealSmall: 'motion.duration.revealSmall', reveal: 'motion.duration.reveal', maximumStagger: 'motion.staggerMax',
  } as Table,
  motionEasing: { standard: 'motion.easing.standard', enter: 'motion.easing.enter', exit: 'motion.easing.exit' } as Table,
  motionReveal: {
    distanceY: 'motion.distance.reveal', smallDistanceY: 'motion.distance.revealSmall', threshold: 'motion.viewport.amount',
    rootMargin: 'motion.viewport.margin', staggerStep: 'motion.stagger', maxStagger: 'motion.staggerMax',
  } as Table,
  motionPress: { scale: 'motion.press.scale', duration: 'motion.press.duration' } as Table,
  mapPalette: same('mapPalette', ['land', 'water', 'park', 'road', 'roadBorder', 'arterial', 'label', 'route', 'routeOutline', 'origin', 'destination', 'meetingPoint', 'selectedHalo']),
} as const;

// ----------------------------------------------------------------- « flexoki »
export const legacyFlexoki = {
  colors: {
    ...same('colors', ['bg', 'bgSubtle', 'surface', 'surfaceRaised', 'surfaceMuted', 'text', 'textSecondary', 'textMuted', 'textDisabled', 'border', 'borderStrong', 'accent', 'accentHover', 'accentPressed', 'accentSoft', 'onAccent']),
    status: 'colors.status',
  } as Table,
  base: same('palette', ['paper', 'ink', 'blue', 'selection', 'muted', 'creamDark', 'creamDeeper', 'inkMuted', 'inkSoft', 'blueBright', 'red', 'orange', 'yellow', 'green', 'cyan', 'brown']),
  fontFamily: {
    heading: 'typography.fontFamily.heading', body: 'typography.fontFamily.body',
    fallbackHeading: 'typography.native.fallbackHeading', fallbackBody: 'typography.native.fallbackBody',
  } as Table,
  size: same('typography.size', ['caption', 'label', 'bodySmall', 'body', 'bodyLarge', 'h6', 'h5', 'h4', 'h3', 'h2', 'h1Min', 'h1Max', 'numericXL']),
  lineHeight: same('typography.lineHeight', ['tight', 'heading', 'body']),
  weight: same('typography.weight', ['regular', 'medium', 'semibold', 'bold']),
  spacing: same('spacing', ['0', '1', '2', '3', '4', '5', '6', '8', '10', '12', '16', '20', '24']),
  layout: {
    containerMax: 'layout.containerMax', readingMax: 'layout.readingMax', webGutterMin: 'layout.gutterMin', webGutterMax: 'layout.gutterMax',
    webBreakpointCompact: 'breakpoints.sm', webBreakpointTablet: 'breakpoints.lg', webBreakpointWide: 'breakpoints.xl',
    webGridGap: 'layout.gridGap.wide', mobileGutter: 'layout.mobileGutter',
  } as Table,
  radius: same('radius', ['none', 'sm', 'control', 'md', 'pill']),
  borderWidth: 'border.width',
  motionDuration: same('motion.duration', ['fast', 'base', 'reveal', 'revealSlow']),
  motionDistance: { reveal: 'motion.distance.reveal', revealSmall: 'motion.distance.revealSmall' } as Table,
  motionOther: {
    stagger: 'motion.stagger', staggerMax: 'motion.staggerMax', viewportAmount: 'motion.viewport.amount', viewportMargin: 'motion.viewport.margin',
    easingStandard: 'motion.easing.standardPoints',
  } as Table,
} as const;

// ------------------------------------------------------------------ « canvas »
export const legacyCanvas = {
  colors: {
    canvas: 'colors.bg', surface: 'colors.surface', surfaceSubtle: 'colors.bgSubtle', surfaceInverse: 'colors.surfaceInverse',
    textPrimary: 'colors.text', textSecondary: 'colors.textSecondary', textTertiary: 'colors.textMuted',
    borderSubtle: 'colors.border', borderStrong: 'colors.borderStrong',
    brandPrimary: 'colors.accent', brandPrimaryHover: 'colors.accentHover', brandPrimarySoft: 'colors.accentSoft', accentWarm: 'colors.accentWarm',
    success: 'colors.status.success.text', successSoft: 'colors.status.success.bg', warning: 'colors.status.warning.text', warningSoft: 'colors.status.warning.bg',
    danger: 'colors.status.danger.text', dangerSoft: 'colors.status.danger.bg', focusRing: 'colors.focusRing', overlay: 'colors.overlay',
  } as Table,
  spacing: same('spacing', ['1', '2', '3', '4', '5', '6', '8', '10', '12', '16', '20', '24', '32']),
  radii: { xs: 'radius.sm', sm: 'radius.control', md: 'radius.md', lg: 'radius.lg', pill: 'radius.pill' } as Table,
  motion: { revealDurationMs: 'motion.duration.reveal', revealDistancePx: 'motion.distance.reveal', revealEasing: 'motion.easing.standard', staggerMs: 'motion.stagger' } as Table,
  typography: {
    'display-xl': 'typography.size.displayXl', 'display-lg': 'typography.size.displayLg', h1: 'typography.size.h1Min', h2: 'typography.scale.4xl', h3: 'typography.size.h4',
    h4: 'typography.size.h5', 'body-lg': 'typography.size.bodyLarge', body: 'typography.size.body', 'body-sm': 'typography.size.bodySmall',
    label: 'typography.size.label', meta: 'typography.size.caption', 'mono-sm': 'typography.size.caption',
  } as Table,
  shadows: { popover: 'shadow.popover', sheet: 'shadow.sheet' } as Table,
  layout: {
    contentEditorial: 'layout.containerEditorialMax', contentSearch: 'layout.containerSearchMax', breakpoint2xl: 'breakpoints.xxl',
    marginWide: 'layout.margin.wide', marginTablet: 'layout.margin.tablet', marginCompact: 'layout.margin.compact',
    gutterWide: 'layout.gridGap.wide', gutterTablet: 'layout.gridGap.tablet', gutterCompact: 'layout.gridGap.compact',
  } as Table,
  borderWidth: { default: 'border.width', strong: 'border.widthStrong' } as Table,
} as const;

export const legacy = { inter: legacyInter, flexoki: legacyFlexoki, canvas: legacyCanvas } as const;

/**
 * Valeurs d'origine modifiées volontairement par la fusion (la référence l'emporte).
 * Documentées dans docs/design-system/FUSION.md et vérifiées par test/no-regression.test.ts : toute différence de valeur
 * avec une source doit figurer ici, et toute entrée ici doit correspondre à une différence réelle.
 * Format : [système, `groupe.clé` (ou `groupe.*` pour tout un groupe), valeur d'origine, valeur unifiée].
 */
export const intentionalChanges: ReadonlyArray<readonly [LegacySystem, string, string, string]> = [
  // « Inter »
  ['inter', 'colors.*', 'palette bleu-gris (fond #FAF9F6, accent #2B55D4)', 'palette YENAWA (fond #FFFFFF, accent #1647C0)'],
  ['inter', 'fontFamily.*', 'Inter (interface), JetBrains Mono (données)', 'Inter (titres et corps), monospace système (codes)'],
  ['inter', 'lineHeight.tight', '1.08', String(typography.lineHeight.tight)],
  ['inter', 'lineHeight.heading', '1.16', String(typography.lineHeight.heading)],
  ['inter', 'lineHeight.body', '1.5', String(typography.lineHeight.body)],
  ['inter', 'radius.xs', '4', `${radius.sm}`],
  ['inter', 'radius.sm', '8', `${radius.control}`],
  ['inter', 'radius.xl', '20', `${radius.lg} (plafond : 16 px)`],
  ['inter', 'motionDuration.reveal', '500', `${motion.duration.reveal}`],
  ['inter', 'motionEasing.standard', 'cubic-bezier(0.2, 0.7, 0.2, 1)', motion.easing.standard],
  ['inter', 'motionReveal.threshold', '0.14', String(motion.viewport.amount)],
  ['inter', 'motionReveal.staggerStep', '72', String(motion.stagger)],
  ['inter', 'breakpoints.xxl', '1536', String(breakpoints.xxl)],
  ['inter', 'mapPalette.*', 'carte bleu-gris', 'carte recolorée sur la palette YENAWA'],
  // « canvas »
  ['canvas', 'colors.*', 'palette canvas (fond #F7F7F4, accent #244EDB)', 'palette YENAWA (fond #FFFFFF, accent #1647C0)'],
  ['canvas', 'radii.xs', '4', `${radius.sm}`],
  ['canvas', 'radii.sm', '8', `${radius.control}`],
  ['canvas', 'motion.revealDurationMs', '560', `${motion.duration.reveal}`],
  ['canvas', 'motion.staggerMs', '64', String(motion.stagger)],
  ['canvas', 'shadows.*', 'ombres teintées #171B22', 'ombres teintées sur le bleu nuit #0B1B33'],
  // « Flexoki » (ancienne référence, remplacée par la charte YENAWA : les noms de tokens sont conservés, seules les valeurs changent)
  ['flexoki', 'fontFamily.*', 'Geist (titres), JetBrains Mono (corps)', 'Inter (titres et corps), monospace système (codes)'],
  ['flexoki', 'colors.*', 'palette Flexoki Light (fond #FFFCF0, encre #100F0F, accent #205EA6)', 'palette YENAWA (fond #FFFFFF, texte #0B1B33, accent #1647C0)'],
  ['flexoki', 'radius.sm', '2', `${radius.sm}`],
  ['flexoki', 'radius.control', '4', `${radius.control}`],
  ['flexoki', 'radius.md', '6', `${radius.md}`],
];
