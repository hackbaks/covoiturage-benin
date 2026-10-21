import { ReactNode } from 'react';
import { GestureResponderEvent, Pressable, View } from 'react-native';
import { MIN_TOUCH, useTheme } from './theme';

interface Props {
  children?: ReactNode;
  onPress?: (e: GestureResponderEvent) => void;
  onLongPress?: ((e: GestureResponderEvent) => void) | null;
  accessibilityState?: { selected?: boolean };
  accessibilityLabel?: string;
  testID?: string;
}

/**
 * Onglet de la barre de navigation (maquette Figma) : fond de la page, icône et petit libellé ; l'onglet actif est en bleu
 * d'accent et porte aussi un trait supérieur de 2 px (l'état n'est jamais porté par la couleur seule) et l'état `selected`.
 * Hauteur d'au moins 48 dp.
 */
export function TabBarButton({ children, onPress, onLongPress, accessibilityState, accessibilityLabel, testID }: Props) {
  const t = useTheme();
  const selected = accessibilityState?.selected === true;
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      onPress={onPress}
      onLongPress={onLongPress ?? undefined}
      style={{ flex: 1, minHeight: MIN_TOUCH, backgroundColor: 'transparent' }}
    >
      <View style={{ height: 2, backgroundColor: selected ? t.primary : 'transparent' }} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 }}>{children}</View>
    </Pressable>
  );
}
