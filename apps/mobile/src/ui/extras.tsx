import { ReactNode } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { DEMO_MODE } from '../config';
import { Banner, Body } from './kit';
import { Text } from './Text';
import { cardRadius, space, useFontSet, useTheme } from './theme';

/** Bandeau de démonstration : rappelle qu'aucun argent réel ne circule. */
export function DemoBanner() {
  if (!DEMO_MODE) return null;
  return <Banner tone="warn">Mode démonstration : aucun argent réel n’est débité.</Banner>;
}

/** Ligne « libellé : valeur » alignée (montants, détails) ; `numeric` : valeur en Geist à chiffres tabulaires (montants, nombres). */
export function KeyValue({ label, value, strong, numeric }: { label: string; value: ReactNode; strong?: boolean; numeric?: boolean }) {
  const t = useTheme();
  const f = useFontSet();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }} accessible accessibilityLabel={`${label} : ${typeof value === 'string' ? value : ''}`}>
      <Text style={{ color: t.muted, fontSize: 14, flexShrink: 1 }}>{label}</Text>
      <Text style={[{ color: t.text, fontSize: 16, fontWeight: strong ? '700' : '500', textAlign: 'right' }, numeric ? { fontFamily: strong ? f.headingBold : f.numeric, fontVariant: ['tabular-nums'] } : null]}>{value}</Text>
    </View>
  );
}

/** Pastille d'étapes de saisie ou de sélection (filtre). Ne dépend que de la couleur d'accent. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 }}>
      <View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: value ? t.primary : t.borderControl, padding: 3, alignItems: value ? 'flex-end' : 'flex-start' }}>
        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: t.surfaceRaised }} />
      </View>
      <Body style={{ flex: 1 }}>{label}</Body>
      <Text style={{ color: t.muted, fontSize: 13 }}>{value ? 'Oui' : 'Non'}</Text>
    </Pressable>
  );
}

/** Vignette de véhicule (carrée, bordure fine). Sans photo : initiales de la marque. */
export function VehicleThumb({ uri, brand, size = 64 }: { uri?: string; brand: string; size?: number }) {
  const t = useTheme();
  const frame = { width: size, height: size, borderWidth: 1, borderColor: t.border, borderRadius: cardRadius, backgroundColor: t.bgSubtle, alignItems: 'center' as const, justifyContent: 'center' as const };
  if (!uri) {
    return (
      <View style={frame} accessibilityLabel="Aucune photo du véhicule">
        <Text style={{ color: t.muted, fontWeight: '700' }}>{brand.slice(0, 2).toUpperCase()}</Text>
      </View>
    );
  }
  return <Image source={{ uri }} accessibilityLabel={`Photo du véhicule ${brand}`} style={frame} resizeMode="cover" />;
}

/** Galerie horizontale : l'image sélectionnée est affichée en grand, les autres en vignettes. */
export function PhotoGallery({ photos, label }: { photos: string[]; label: string }) {
  const t = useTheme();
  if (photos.length === 0) return null;
  return (
    <ScrollView horizontal accessibilityLabel={label} contentContainerStyle={{ gap: space.sm }} showsHorizontalScrollIndicator={false}>
      {photos.map((uri, i) => (
        <Image key={uri} source={{ uri }} accessibilityLabel={`${label}, photo ${i + 1} sur ${photos.length}`} style={{ width: 220, height: 150, borderWidth: 1, borderColor: t.border, borderRadius: cardRadius }} resizeMode="cover" />
      ))}
    </ScrollView>
  );
}
