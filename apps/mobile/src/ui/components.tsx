import { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import type { Tone } from '../lib/format';
import { tintPair, type Tint } from './Avatar';
import { Icon, type IconName } from './Icon';
import { Badge, Body } from './kit';
import { Text } from './Text';
import { MIN_TOUCH, cardRadius, radius, space, useFontSet, useTheme, type Theme } from './theme';

/**
 * Briques communes des écrans de l'étape 8 (maquettes Figma B1 à B12 et C1 à C8). Aucune couleur ni police ici :
 * tout vient du thème (`useTheme`), et l'état n'est jamais porté par la couleur seule (le libellé accompagne l'icône).
 */

export { Icon, type IconName };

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

/** Pastille de statut compacte : point + libellé (le point reprend la teinte, le libellé reste obligatoire). Même rendu que `Badge`. */
export function StatusPill({ text, tone = 'neutral', dot = true }: { text: string; tone?: Tone; dot?: boolean }) {
  return <Badge text={text} tone={tone} dot={dot} />;
}

/**
 * Occupation des places en segments : une case par place (pleine = occupée, vide = libre). Annoncée comme une barre de
 * progression (« n place(s) occupée(s) sur N ») ; sous chaque case, un mot (« Occupée » / « Libre ») double la couleur
 * tant que le nombre de places reste lisible (4 au plus).
 */
export function SeatSegments({ total, booked, label }: { total: number; booked: number; label: string }) {
  const t = useTheme();
  const count = Math.max(0, Math.floor(total));
  const filled = Math.max(0, Math.min(count, Math.floor(booked)));
  if (count === 0) return null;
  const captions = count <= 4;
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: count, now: filled }} style={{ flexDirection: 'row', gap: space.xs }}>
      {Array.from({ length: count }, (_, i) => {
        const taken = i < filled;
        return (
          <View key={i} style={{ flex: 1, gap: space.xs }}>
            <View style={{ height: 6, backgroundColor: taken ? t.accentWarm : t.border }} />
            {captions ? <Text style={{ color: t.muted, fontSize: 12 }}>{`Place ${i + 1} : ${taken ? 'occupée' : 'libre'}`}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

/** Trajet d'un point à un autre : pastilles reliées par un trait, heure facultative à droite de chaque point. */
export function RouteStops({ origin, destination, originTime, destinationTime }: { origin: string; destination: string; originTime?: string; destinationTime?: string }) {
  const t = useTheme();
  const f = useFontSet();
  const stop = (label: string, time: string | undefined, color: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 32 }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color }} />
      <Text style={{ flex: 1, color: t.text, fontSize: 20, lineHeight: 26, fontFamily: f.heading, fontWeight: '600' }}>{label}</Text>
      {time ? <Text style={{ color: t.muted, fontSize: 14, fontFamily: f.numeric, fontVariant: ['tabular-nums'] }}>{time}</Text> : null}
    </View>
  );
  return (
    <View accessible accessibilityLabel={`De ${origin} à ${destination}`}>
      {stop(origin, originTime, t.primary)}
      <View style={{ width: 2, height: 12, marginLeft: 5, backgroundColor: t.border }} />
      {stop(destination, destinationTime, t.accentWarm)}
    </View>
  );
}

/** Icône dans un rond teinté (bleu ou orange du design system, ou teinte de statut). Décorative. */
export function IconCircle({ name, tint, tone = 'neutral', size = 40 }: { name: IconName; tint?: Tint; tone?: Tone; size?: number }) {
  const t = useTheme();
  const pair = tint ? tintPair(t, tint) : tonePair(t, tone);
  const fg = 'fg' in pair ? pair.fg : pair.text;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: pair.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={name} size={Math.round(size * 0.45)} color={fg} />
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
  tint,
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
  /** Teinte du rond d'icône (bleu ou orange du design system) ; à défaut, celle du statut. */
  tint?: Tint;
  title: string;
  detail?: string;
  detailTone?: Tone;
  badge?: string;
  badgeTone?: Tone;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const f = useFontSet();
  const detailColor = detailTone ? tonePair(t, detailTone).text : t.muted;
  const body = (
    <>
      <IconCircle name={icon} tint={tint} tone={tone} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: t.text, fontSize: 16, lineHeight: 22, fontWeight: '600', fontFamily: f.heading }}>{title}</Text>
        {detail ? <Text style={{ color: detailColor, fontSize: 13 }}>{detail}</Text> : null}
      </View>
      {badge ? <StatusPill text={badge} tone={badgeTone ?? tone} /> : null}
      {onPress ? <Icon name="chevron-right" size={18} color={t.muted} /> : null}
    </>
  );
  const frame = { minHeight: MIN_TOUCH + space.md, flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.md, padding: space.md, backgroundColor: t.surfaceRaised, borderColor: t.border, borderWidth: 1, borderRadius: cardRadius };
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
    <View style={{ flexDirection: 'row', gap: space.sm, padding: space.md, backgroundColor: t.surface, borderColor: t.border, borderWidth: 1, borderRadius: cardRadius }}>
      <Icon name={icon} size={18} color={t.primary} />
      <View style={{ flex: 1, gap: 2 }}>
        {title ? <Text style={{ color: t.text, fontSize: 14, fontWeight: '700' }}>{title}</Text> : null}
        {typeof children === 'string' ? <Body small muted>{children}</Body> : children}
      </View>
    </View>
  );
}

/**
 * Titre de section en Geist, avec un compteur dans une pastille ronde (`count` : orange brique par défaut, `countTone="blue"`
 * pour une liste de personnes déjà confirmées) et un petit complément à droite (`aside`).
 */
export function SectionTitle({ title, aside, count, countTone = 'orange' }: { title: string; aside?: string; count?: number; countTone?: Tint }) {
  const t = useTheme();
  const f = useFontSet();
  const pill = count === undefined ? null : countTone === 'orange' ? { bg: t.accentWarm, fg: t.onPrimary } : { bg: t.accentSoft, fg: t.primary };
  return (
    <View accessibilityRole="header" accessible accessibilityLabel={count === undefined ? title : `${title} (${count})`} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 }}>
        <Text style={{ color: t.text, fontSize: 22, lineHeight: 28, fontWeight: '700', fontFamily: f.headingBold, flexShrink: 1 }}>{title}</Text>
        {pill ? (
          <View style={{ minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: pill.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: pill.fg, fontSize: 13, fontWeight: '700', fontFamily: f.numeric, fontVariant: ['tabular-nums'] }}>{count}</Text>
          </View>
        ) : null}
      </View>
      {aside ? <Text style={{ color: t.muted, fontSize: 13, flexShrink: 1, textAlign: 'right' }}>{aside}</Text> : null}
    </View>
  );
}
