import { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Tone } from '../lib/format';
import { MIN_TOUCH, radius, space, useTheme } from './theme';

/** Écran avec zone sûre, défilement et clavier qui ne masque pas les champs. */
export function Screen({ children, scroll = true, padded = true }: { children: ReactNode; scroll?: boolean; padded?: boolean }) {
  const t = useTheme();
  const content = <View style={[padded && { padding: space.lg, gap: space.md }]}>{children}</View>;
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: t.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>{content}</ScrollView> : content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function H1({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={{ color: t.text, fontSize: 24, fontWeight: '700' }}>{children}</Text>;
}

export function H2({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <Text accessibilityRole="header" style={{ color: t.text, fontSize: 18, fontWeight: '700' }}>{children}</Text>;
}

export function Body({ children, muted, small, style }: { children: ReactNode; muted?: boolean; small?: boolean; style?: object }) {
  const t = useTheme();
  return <Text style={[{ color: muted ? t.muted : t.text, fontSize: small ? 13 : 16, lineHeight: small ? 18 : 22 }, style]}>{children}</Text>;
}

export function Card({ children, onPress, accessibilityLabel, style }: { children: ReactNode; onPress?: () => void; accessibilityLabel?: string; style?: ViewStyle }) {
  const t = useTheme();
  const base: ViewStyle = { backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: radius, padding: space.lg, gap: space.sm };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, style, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const inactive = disabled || loading;
  const bg = variant === 'primary' ? t.primary : t.surface;
  const fg = variant === 'primary' ? t.onPrimary : variant === 'danger' ? t.danger : t.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor: variant === 'danger' ? t.danger : variant === 'primary' ? t.primary : t.border },
        inactive && { opacity: 0.55 },
        pressed && { opacity: 0.85 },
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontSize: 16, fontWeight: '600' }}>{title}</Text>}
    </Pressable>
  );
}

export function TextField({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: t.text, fontWeight: '600' }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        {...props}
        style={[styles.input, { color: t.text, backgroundColor: t.surface, borderColor: error ? t.danger : t.border }, props.style]}
      />
      {hint && !error && <Text style={{ color: t.muted, fontSize: 13 }}>{hint}</Text>}
      {error && <Text accessibilityRole="alert" style={{ color: t.danger, fontSize: 13 }}>{error}</Text>}
    </View>
  );
}

export function Badge({ text, tone = 'neutral' }: { text: string; tone?: Tone }) {
  const t = useTheme();
  const color = { good: t.good, warn: t.warn, bad: t.danger, neutral: t.muted }[tone];
  // La couleur est doublée d'un texte : l'information ne repose jamais sur la couleur seule.
  return (
    <View style={{ alignSelf: 'flex-start', borderColor: color, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 }}>
      <Text style={{ color, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

export function Banner({ children, tone = 'bad' }: { children: ReactNode; tone?: 'bad' | 'good' | 'warn' }) {
  const t = useTheme();
  const color = { bad: t.danger, good: t.good, warn: t.warn }[tone];
  return (
    <View accessibilityRole="alert" style={{ borderColor: color, borderWidth: 1, borderRadius: radius, padding: space.md, backgroundColor: t.surface }}>
      <Text style={{ color, fontWeight: '600' }}>{children}</Text>
    </View>
  );
}

export function Loading({ label = 'Chargement…' }: { label?: string }) {
  const t = useTheme();
  return (
    <View accessibilityLabel={label} style={{ padding: space.xl, alignItems: 'center', gap: space.sm }}>
      <ActivityIndicator color={t.primary} />
      <Text style={{ color: t.muted }}>{label}</Text>
    </View>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <View style={{ padding: space.xl, alignItems: 'center', gap: space.sm }}>
      <H2>{title}</H2>
      {text && <Body muted style={{ textAlign: 'center' }}>{text}</Body>}
      {action}
    </View>
  );
}

export function Row({ children, gap = space.sm, wrap }: { children: ReactNode; gap?: number; wrap?: boolean }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap, flexWrap: wrap ? 'wrap' : 'nowrap' }}>{children}</View>;
}

/** Choix parmi quelques options (nombre de places, jours…). */
export function Chips<T extends string | number>({ options, value, onChange, multiple, label }: { options: { value: T; label: string }[]; value: T | T[]; onChange: (v: T) => void; multiple?: boolean; label?: string }) {
  const t = useTheme();
  const selected = (v: T) => (multiple ? (value as T[]).includes(v) : value === v);
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {options.map((o) => (
        <Pressable
          key={String(o.value)}
          accessibilityRole={multiple ? 'checkbox' : 'radio'}
          accessibilityState={{ selected: selected(o.value), checked: selected(o.value) }}
          onPress={() => onChange(o.value)}
          style={[styles.chip, { borderColor: selected(o.value) ? t.primary : t.border, backgroundColor: selected(o.value) ? t.primary : t.surface }]}
        >
          <Text style={{ color: selected(o.value) ? t.onPrimary : t.text, fontWeight: '600' }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border }} />;
}

const styles = StyleSheet.create({
  button: { minHeight: MIN_TOUCH, borderRadius: radius, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.lg },
  input: { minHeight: MIN_TOUCH, borderRadius: radius, borderWidth: 1, paddingHorizontal: space.md, fontSize: 16 },
  chip: { minHeight: 44, minWidth: 48, paddingHorizontal: space.md, borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
