import { View } from 'react-native';
import { space, useTheme } from './theme';
import { Text } from './Text';

export const BRAND_NAME = 'YENAWA';
export const BRAND_SLOGAN = 'Connexion & Émotion.';
export const BRAND_TAGLINE = 'Une plateforme. Des possibilités infinies.';

/** Bloc de marque des écrans d'entrée (connexion, première prise de contact) : nom, signature et mention, centrés. */
export function BrandHeader() {
  const t = useTheme();
  return (
    <View accessibilityRole="header" style={{ alignItems: 'center', gap: space.xs, paddingVertical: space.md }}>
      <Text style={{ color: t.primary, fontSize: 34, fontWeight: '800', letterSpacing: -0.5 }}>{BRAND_NAME}</Text>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{BRAND_SLOGAN}</Text>
      <Text style={{ color: t.muted, fontSize: 14, textAlign: 'center' }}>{BRAND_TAGLINE}</Text>
    </View>
  );
}
