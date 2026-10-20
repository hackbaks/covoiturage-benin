import { Feather } from '@expo/vector-icons';
import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import type { Tone } from '../lib/format';
import { Body } from './kit';
import { Text } from './Text';
import { MIN_TOUCH, cardRadius, radius, space, useFontSet, useTheme, type Theme } from './theme';

/**
 * Briques communes des écrans de l'étape 8 (maquettes Figma B1 à B12 et C1 à C8). Aucune couleur ni police ici :
 * tout vient du thème (`useTheme`), et l'état n'est jamais porté par la couleur seule (le libellé accompagne l'icône).
 */

export type IconName = keyof typeof Feather.glyphMap;

/** Icône du jeu Feather (contour, une seule famille dans toute l'application). Décorative : le sens vient du texte voisin. */
export function Icon({ name, size = 18, color }: { name: IconName; size?: number; color?: string }) {
  const t = useTheme();
  return <Feather name={name} size={size} color={color ?? t.text} accessible={false} importantForAccessibility="no" />;
}

/** Teinte de statut (fond + texte foncé, contraste AA) pour une tonalité métier. */
export function tonePair(t: Theme, tone: Tone) {
  return { good: t.status.success, warn: t.status.warning, bad: t.status.danger, neutral: t.status.neutral }[tone];
}

/** Barre de progression : valeur entre 0 et 1, annoncée aux lecteurs d'écran avec son libellé. */
export function ProgressBar({ value, label }: { value: number; label: string }) {
  const t = useTheme();
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct * 100) }}
      style={{ height: 8, borderRadius: 999, backgroundColor: t.surfaceMuted, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: t.primary }} />
    </View>
  );
}

/** Pastille de statut compacte : point + libellé (le point reprend la teinte, le libellé reste obligatoire). */
export function StatusPill({ text, tone = 'neutral', dot }: { text: string; tone?: Tone; dot?: boolean }) {
  const t = useTheme();
  const pair = tonePair(t, tone);
  return (
    <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: pair.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 }}>
      {dot && <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: pair.text }} />}
      <Text style={{ color: pair.text, fontSize: 12, fontWeight: '700' }}>{text}</Text>
    </View>
  );
}

/**
 * Ligne de liste : icône dans un rond teinté, titre, détail, pastille de statut et chevron si la ligne est cliquable.
 * Sert aux listes de critères, de pièces, de véhicules et de réservations.
 */
export function ListRow({
  icon,
  tone = 'neutral',
  title,
  detail,
  detailTone,
  badge,
  badgeTone,
  onPress,
  accessibilityLabel,
}: {
  icon: IconName;
  tone?: Tone;
  title: string;
  detail?: string;
  detailTone?: Tone;
  badge?: string;
  badgeTone?: Tone;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const iconPair = tonePair(t, tone);
  const detailColor = detailTone ? tonePair(t, detailTone).text : t.muted;
  const body = (
    <>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: iconPair.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={16} color={iconPair.text} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontSize: 15, fontWeight: '500' }}>{title}</Text>
        {detail ? <Text style={{ color: detailColor, fontSize: 13 }}>{detail}</Text> : null}
      </View>
      {badge ? <StatusPill text={badge} tone={badgeTone ?? tone} /> : null}
      {onPress ? <Icon name="chevron-right" size={18} color={t.muted} /> : null}
    </>
  );
  const frame = { minHeight: 56, flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.md, padding: space.md, backgroundColor: t.surfaceRaised, borderColor: t.border, borderWidth: 1, borderRadius: cardRadius };
  if (!onPress) return <View style={frame} accessible accessibilityLabel={accessibilityLabel ?? [title, detail, badge].filter(Boolean).join(', ')}>{body}</View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? [title, detail, badge].filter(Boolean).join(', ')} onPress={onPress} style={({ pressed }) => [frame, pressed && { backgroundColor: t.bgSubtle }]}>
      {body}
    </Pressable>
  );
}

/** Choix exclusif entre 2 à 4 options courtes (ex. confirmation immédiate / sur demande). Une seule option est active. */
export function SegmentedControl<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', borderWidth: 1, borderColor: t.borderControl, borderRadius: radius, overflow: 'hidden' }}>
      {options.map((o, i) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => onChange(o.value)}
            style={{ flex: 1, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm, backgroundColor: on ? t.primary : t.surface, borderLeftWidth: i === 0 ? 0 : 1, borderLeftColor: t.borderControl }}
          >
            <Text style={{ color: on ? t.onPrimary : t.text, fontSize: 14, fontWeight: '600', textAlign: 'center' }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Encart d'information : fond atténué, icône et titre facultatifs. Pour une règle ou une précision, jamais pour une erreur (voir `Banner`). */
export function InfoPanel({ icon = 'info', title, children }: { icon?: IconName; title?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, padding: space.md, backgroundColor: t.bgSubtle, borderColor: t.border, borderWidth: 1, borderRadius: cardRadius }}>
      <Icon name={icon} size={18} color={t.primary} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Text style={{ color: t.text, fontSize: 14, fontWeight: '700' }}>{title}</Text> : null}
        {typeof children === 'string' ? <Body small muted>{children}</Body> : children}
      </View>
    </View>
  );
}

/** Titre de section avec un complément à droite (compteur, lien). */
export function SectionTitle({ title, aside }: { title: string; aside?: string }) {
  const t = useTheme();
  const f = useFontSet();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.md }}>
      <Text accessibilityRole="header" style={{ color: t.text, fontSize: 20, lineHeight: 26, fontWeight: '700', fontFamily: f.heading, flexShrink: 1 }}>{title}</Text>
      {aside ? <Text style={{ color: t.muted, fontSize: 13 }}>{aside}</Text> : null}
    </View>
  );
}
