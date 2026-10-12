import { colors, controlSize, radius, spacing, typography } from './tokens';

/**
 * Thème React Native. Conserve les clés historiques de l'application mobile (bg, surface, text, muted, border,
 * primary, onPrimary, danger, warn, good, focus) pour ne casser aucun écran, et ajoute les rôles du design system.
 * Un seul thème : le mode clair de la référence (Omarchy / Flexoki Light).
 */
export interface NativeTheme {
  dark: false;
  // Clés historiques
  bg: string;
  surface: string;
  text: string;
  muted: string;
  border: string;
  primary: string;
  onPrimary: string;
  danger: string;
  warn: string;
  good: string;
  focus: string;
  // Rôles du design system
  bgSubtle: string;
  surfaceRaised: string;
  surfaceMuted: string;
  textSecondary: string;
  textDisabled: string;
  borderStrong: string;
  borderControl: string;
  accentSoft: string;
  accentHover: string;
  accentPressed: string;
  accentWarm: string;
  overlay: string;
  status: typeof colors.status;
}

export const lightTheme: NativeTheme = {
  dark: false,
  bg: colors.bg,
  surface: colors.surface,
  text: colors.text,
  muted: colors.textMuted,
  border: colors.border,
  primary: colors.accent,
  onPrimary: colors.onAccent,
  danger: colors.status.danger.text,
  warn: colors.status.warning.text,
  good: colors.status.success.text,
  focus: colors.focusRing,
  bgSubtle: colors.bgSubtle,
  surfaceRaised: colors.surfaceRaised,
  surfaceMuted: colors.surfaceMuted,
  textSecondary: colors.textSecondary,
  textDisabled: colors.textDisabled,
  borderStrong: colors.borderStrong,
  borderControl: colors.borderControl,
  accentSoft: colors.accentSoft,
  accentHover: colors.accentHover,
  accentPressed: colors.accentPressed,
  accentWarm: colors.accentWarm,
  overlay: colors.overlay,
  status: colors.status,
};

/** Espacement natif : échelle de 4 (`space.md` = 12 …) et alias numériques du design system. */
export const space = { xs: spacing[1], sm: spacing[2], md: spacing[3], lg: spacing[4], xl: spacing[6], xxl: spacing[8] } as const;

/** Rayon par défaut des contrôles (la référence est carrée) et des grands panneaux. */
export const controlRadius = radius.control;
export const panelRadius = radius.lg;

/** Zone tactile minimale (48 dp) : l'application est utilisée en marchant, souvent d'une main. */
export const MIN_TOUCH = controlSize.nativeTapTarget;

/** Familles de polices natives : valables seulement une fois les fichiers chargés (expo-font) ; sinon repli système. */
export function fontFamilies(loaded: boolean) {
  const n = typography.native;
  return loaded
    ? { heading: n.heading, headingBold: n.headingBold, body: n.body, bodyMedium: n.bodyMedium, bodyBold: n.bodyBold, reading: n.reading }
    : { heading: undefined, headingBold: undefined, body: undefined, bodyMedium: undefined, bodyBold: undefined, reading: undefined };
}
