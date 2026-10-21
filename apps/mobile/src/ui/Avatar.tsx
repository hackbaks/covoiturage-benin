import { View } from 'react-native';
import { Text } from './Text';
import { useFontSet, useTheme, type Theme } from './theme';

export type Tint = 'blue' | 'orange';

/** Fond et texte d'une teinte (bleu d'accent ou orange brique), paires du design system à contraste AA. */
export function tintPair(t: Theme, tint: Tint) {
  return tint === 'orange' ? { bg: t.accentWarmSoft, fg: t.onAccentWarmSoft } : { bg: t.accentSoft, fg: t.primary };
}

/** Initiales d'une personne : première lettre du prénom et du nom (deux au plus), « ? » si le nom est inconnu. */
export function initialsOf(name: string | null | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const letters = parts.length === 1 ? Array.from(parts[0]).slice(0, 2) : [Array.from(parts[0])[0], Array.from(parts[parts.length - 1])[0]];
  return letters.join('').toLocaleUpperCase('fr-FR');
}

/** Teinte stable d'une personne (alternance bleu / orange d'après son nom) pour varier les avatars d'une liste. */
export function tintFor(name: string | null | undefined): Tint {
  const sum = Array.from(name ?? '').reduce((n, c) => n + c.codePointAt(0)!, 0);
  return sum % 2 === 0 ? 'blue' : 'orange';
}

/**
 * Avatar à initiales : rond teinté. Décoratif par défaut (le nom est écrit à côté) ; passer `label` pour l'annoncer seul.
 */
export function Avatar({ name, tint, size = 48, label }: { name: string | null | undefined; tint?: Tint; size?: number; label?: string }) {
  const t = useTheme();
  const f = useFontSet();
  const pair = tintPair(t, tint ?? tintFor(name));
  const hidden = label ? {} : ({ accessible: false, importantForAccessibility: 'no-hide-descendants' } as const);
  return (
    <View
      {...hidden}
      accessibilityLabel={label}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: pair.bg, alignItems: 'center', justifyContent: 'center' }}
    >
      <Text style={{ color: pair.fg, fontSize: Math.round(size * 0.36), fontWeight: '700', fontFamily: f.headingBold }}>{initialsOf(name)}</Text>
    </View>
  );
}
