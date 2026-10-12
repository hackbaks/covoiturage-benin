import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Body } from './kit';
import { useTheme } from './theme';
import { Text } from './Text';

interface CheckRowProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Texte lu par les lecteurs d'écran ; reprend le sens de la case. */
  label: string;
  children: ReactNode;
}

/** Case à cocher accessible : zone tactile d'au moins 48 pt, état annoncé, jamais portée par la couleur seule (✓ visible). */
export function CheckRow({ checked, onChange, label, children }: CheckRowProps) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', minHeight: 48 }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: t.primary, backgroundColor: checked ? t.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {checked && <Text style={{ color: t.onPrimary, fontWeight: '800' }}>✓</Text>}
      </View>
      <Body style={{ flex: 1 }}>{children}</Body>
    </Pressable>
  );
}
