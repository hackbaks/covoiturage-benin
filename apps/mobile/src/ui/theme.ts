import { useSyncExternalStore } from 'react';
import { controlSize, fontFamiliesLoaded, lightTheme, radius as radiusTokens, spacing } from '../design/tokens.generated';

/**
 * Thème de l'application : design system unique de Covoiturage Bénin (mode clair, palette et style des maquettes Figma de l'étape 8).
 * Les valeurs sont générées depuis packages/design-system (voir src/design/tokens.generated.ts) : ne jamais recopier une
 * couleur ici. Un seul thème ; les clés historiques (bg, surface, text, muted, border, primary, onPrimary, danger, warn,
 * good, focus) sont conservées pour tous les écrans.
 */
export type Theme = typeof lightTheme;

export const useTheme = (): Theme => lightTheme;

export const space = { xs: spacing[1], sm: spacing[2], md: spacing[3], lg: spacing[4], xl: spacing[6], xxl: spacing[8] } as const;

/** Rayon des contrôles (boutons, champs). La référence est carrée : les cartes n'ont pas de rayon. */
export const radius = radiusTokens.control;
export const cardRadius = radiusTokens.none;
/** Zone tactile minimale recommandée (48 dp) : l'application est utilisée en marchant, souvent d'une main. */
export const MIN_TOUCH = controlSize.nativeTapTarget;

// ---------------------------------------------------------------------------------------------- polices

/** Passe à vrai quand expo-font a chargé Geist, Source Serif 4 et JetBrains Mono ; avant (ou en cas d'échec), repli sur la police système. */
let customFontsLoaded = false;
const listeners = new Set<() => void>();
export function setCustomFontsLoaded(loaded: boolean): void {
  if (customFontsLoaded === loaded) return;
  customFontsLoaded = loaded;
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export interface FontSet {
  custom: boolean;
  heading: string | undefined;
  headingBold: string | undefined;
  body: string | undefined;
  bodyMedium: string | undefined;
  bodyBold: string | undefined;
  reading: string | undefined;
  numeric: string | undefined;
  eyebrow: string | undefined;
  mono: string | undefined;
}

export function fonts(): FontSet {
  return customFontsLoaded
    ? { custom: true, ...fontFamiliesLoaded }
    : { custom: false, heading: undefined, headingBold: undefined, body: undefined, bodyMedium: undefined, bodyBold: undefined, reading: undefined, numeric: undefined, eyebrow: undefined, mono: undefined };
}

/** Famille correspondant à une graisse (les polices personnalisées ont un fichier par graisse). */
export function bodyFamilyFor(weight: string | number | undefined): string | undefined {
  const f = fonts();
  const w = Number(weight === 'bold' ? 700 : weight === 'normal' || weight === undefined ? 400 : weight);
  return w >= 700 ? f.bodyBold : w >= 500 ? f.bodyMedium : f.body;
}

/** Comme `fonts()`, mais re-rend le composant quand les polices finissent de charger. */
export function useFontSet(): FontSet {
  useSyncExternalStore(subscribe, () => customFontsLoaded);
  return fonts();
}
