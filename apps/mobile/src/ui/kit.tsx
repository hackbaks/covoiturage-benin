import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { ReactNode, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Tone } from '../lib/format';
import { Text } from './Text';
import { MIN_TOUCH, cardRadius, radius, space, useFontSet, useTheme } from './theme';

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
  const f = useFontSet();
  return <Text accessibilityRole="header" style={{ color: t.text, fontSize: 28, lineHeight: 34, fontWeight: '700', fontFamily: f.headingBold }}>{children}</Text>;
}

export function H2({ children }: { children: ReactNode }) {
  const t = useTheme();
  const f = useFontSet();
  return <Text accessibilityRole="header" style={{ color: t.text, fontSize: 20, lineHeight: 26, fontWeight: '700', fontFamily: f.heading }}>{children}</Text>;
}

/** `reading` : longs textes (textes juridiques, charte) en sans-serif Geist pour le confort de lecture, comme le demande le design system. */
export function Body({ children, muted, small, reading, style }: { children: ReactNode; muted?: boolean; small?: boolean; reading?: boolean; style?: object }) {
  const t = useTheme();
  const f = useFontSet();
  return <Text style={[{ color: muted ? t.muted : t.text, fontSize: small ? 13 : 16, lineHeight: small ? 19 : reading ? 26 : 25 }, reading && f.reading ? { fontFamily: f.reading } : null, style]}>{children}</Text>;
}

export function Card({ children, onPress, accessibilityLabel, style }: { children: ReactNode; onPress?: () => void; accessibilityLabel?: string; style?: ViewStyle }) {
  const t = useTheme();
  const base: ViewStyle = { backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: cardRadius, padding: space.lg, gap: space.sm };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={({ pressed }) => [base, style, pressed && { opacity: 0.85 }]}>
      {children}
    </Pressable>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'quiet' | 'danger';

export function Button({
  title,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  accessibilityLabel,
  icon: Icon,
}: {
  title: string;
  icon?: LucideIcon;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const inactive = disabled || loading;
  // Contrat du design system : primaire (accent), secondaire (fond atténué), contour, discret, danger.
  const look = {
    primary: { bg: t.primary, fg: t.onPrimary, border: t.primary, pressed: t.accentHover },
    secondary: { bg: t.bgSubtle, fg: t.text, border: t.border, pressed: t.surfaceMuted },
    outline: { bg: t.surface, fg: t.text, border: t.borderControl, pressed: t.bgSubtle },
    quiet: { bg: 'transparent', fg: t.primary, border: 'transparent', pressed: t.accentSoft },
    danger: { bg: t.surface, fg: t.danger, border: t.danger, pressed: t.status.danger.bg },
  }[variant];
  // Désactivé : couleur ET contraste distincts (jamais seulement une baisse d'opacité). Le chargement garde l'aspect et la largeur.
  const disabledLook = disabled && !loading ? { bg: t.surfaceMuted, fg: t.muted, border: t.border } : null;
  const fg = disabledLook?.fg ?? look.fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: disabledLook?.bg ?? (pressed ? look.pressed : look.bg), borderColor: disabledLook?.border ?? look.border },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm }}>
          {Icon ? <Icon size={18} color={fg} strokeWidth={1.75} importantForAccessibility="no" /> : null}
          <Text style={{ color: fg, fontSize: 16, fontWeight: '700' }}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Bouton rond à icône (ex. cloche des notifications) avec pastille de nombre ; l'étiquette d'accessibilité porte le sens. */
export function IconButton({ icon: Icon, label, badge, onPress }: { icon: LucideIcon; label: string; badge?: number; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.border, backgroundColor: pressed ? t.bgSubtle : t.surface })}
    >
      <Icon size={22} color={t.text} strokeWidth={1.75} importantForAccessibility="no" />
      {badge ? (
        <View importantForAccessibility="no-hide-descendants" style={{ position: 'absolute', top: -2, right: -2, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.primary }}>
          <Text style={{ color: t.onPrimary, fontSize: 11, fontWeight: '700' }}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Liste de navigation (profil, réglages) : cadre arrondi, une rangée par destination (icône, libellé, chevron). */
export function MenuList({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={{ borderWidth: 1, borderColor: t.border, borderRadius: cardRadius, backgroundColor: t.surface, overflow: 'hidden' }}>{children}</View>;
}

export function MenuItem({ icon: Icon, title, onPress, last }: { icon: LucideIcon; title: string; onPress: () => void; last?: boolean }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: pressed ? t.bgSubtle : t.surface, borderBottomWidth: last ? 0 : 1, borderBottomColor: t.border })}
    >
      <Icon size={20} color={t.primary} strokeWidth={1.75} importantForAccessibility="no" />
      <Text style={{ flex: 1, color: t.text, fontSize: 16, fontWeight: '500' }}>{title}</Text>
      <ChevronRight size={18} color={t.muted} strokeWidth={1.75} importantForAccessibility="no" />
    </Pressable>
  );
}

export function TextField({ label, error, hint, ...props }: TextInputProps & { label: string; error?: string | null; hint?: string }) {
  const t = useTheme();
  const [focused, setFocused] = useState(false);
  const f = useFontSet();
  // Focus : bordure d'accent plus épaisse (visible sans dépendre d'une simple nuance) ; erreur : bordure et message de la teinte danger.
  const borderColor = error ? t.danger : focused ? t.primary : t.borderControl;
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: t.text, fontWeight: '500', fontSize: 14 }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        {...props}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          styles.input,
          { color: t.text, backgroundColor: t.surfaceRaised, borderColor, borderWidth: focused || error ? 2 : 1, paddingHorizontal: focused || error ? space.md - 1 : space.md },
          f.body ? { fontFamily: f.body } : null,
          props.style,
        ]}
      />
      {hint && !error && <Text style={{ color: t.muted, fontSize: 13 }}>{hint}</Text>}
      {error && <Text accessibilityRole="alert" style={{ color: t.danger, fontSize: 13 }}>{error}</Text>}
    </View>
  );
}

export function Badge({ text, tone = 'neutral' }: { text: string; tone?: Tone }) {
  const t = useTheme();
  const pair = { good: t.status.success, warn: t.status.warning, bad: t.status.danger, neutral: t.status.neutral }[tone];
  // Fond de statut + texte de la variante foncée (contraste AA) ; le libellé double toujours la couleur.
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: pair.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 }}>
      <Text style={{ color: pair.text, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

export function Banner({ children, tone = 'bad' }: { children: ReactNode; tone?: 'bad' | 'good' | 'warn' }) {
  const t = useTheme();
  const pair = { bad: t.status.danger, good: t.status.success, warn: t.status.warning }[tone];
  return (
    <View accessibilityRole="alert" style={{ borderColor: pair.text, borderWidth: 1, borderRadius: cardRadius, padding: space.md, backgroundColor: pair.bg }}>
      <Text style={{ color: pair.text, fontWeight: '600' }}>{children}</Text>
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
          style={[styles.chip, { borderColor: selected(o.value) ? t.primary : t.borderControl, backgroundColor: selected(o.value) ? t.primary : t.surface }]}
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
