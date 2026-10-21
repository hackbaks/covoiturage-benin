import { StyleSheet, Text as NativeText, type TextProps } from 'react-native';
import { bodyFamilyFor, useFontSet } from './theme';
import { typographyNative } from '../design/tokens.generated';

const designFamilies: readonly string[] = [typographyNative.heading, typographyNative.headingBold, typographyNative.body, typographyNative.bodyMedium, typographyNative.bodyBold, typographyNative.reading, typographyNative.numeric, typographyNative.eyebrow, typographyNative.mono, typographyNative.monoMedium, typographyNative.monoBold];

/**
 * Texte de l'application : applique la police du design system (Source Serif 4 pour le corps) selon la graisse demandée.
 * Les polices personnalisées ont un fichier par graisse : `fontWeight` est alors neutralisé pour éviter un gras artificiel.
 * Tant que les fichiers ne sont pas chargés, la police système est utilisée et rien n'est modifié.
 */
export function Text({ style, ...rest }: TextProps) {
  const set = useFontSet();
  const flat = StyleSheet.flatten(style) ?? {};
  const family = flat.fontFamily ?? bodyFamilyFor(flat.fontWeight);
  // Le poids n'est neutralisé que pour les familles du design system : une famille imposée par l'appelant garde son gras.
  const custom = set.custom && !!family && (flat.fontFamily === undefined || designFamilies.includes(flat.fontFamily));
  return <NativeText {...rest} style={[style, family ? { fontFamily: family } : null, custom ? { fontWeight: 'normal' } : null]} />;
}
