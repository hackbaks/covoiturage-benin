import { router } from 'expo-router';
import { View } from 'react-native';
import { documentProgress, type Criterion, type Slot, SLOT_ICON, SLOT_LABEL, SLOT_TONE, slotDetail, slotTarget, documentTitle } from './dossier';
import type { DriverProfileV2 } from '../api/stage8-driver';
import { Body } from '../ui/kit';
import { ListRow, ProgressBar } from '../ui/components';
import { Text } from '../ui/Text';
import { space, useTheme } from '../ui/theme';

/** Navigation vers une cible calculée par la logique du dossier. */
export function go(target: Criterion['target']): void {
  if (target) router.push(target as never);
}

/** Ligne d'une pièce exigée : icône d'état, titre, détail réel, libellé d'état, appui vers la pièce ou son dépôt. */
export function SlotRow({ slot }: { slot: Slot }) {
  const title = documentTitle(slot.type);
  return (
    <ListRow
      icon={SLOT_ICON[slot.kind]}
      tone={SLOT_TONE[slot.kind]}
      title={title}
      detail={slotDetail(slot)}
      detailTone={slot.kind === 'VERIFIED' || slot.kind === 'PENDING' ? undefined : SLOT_TONE[slot.kind]}
      badge={SLOT_LABEL[slot.kind]}
      onPress={() => go(slotTarget(slot))}
      accessibilityLabel={`${title}, ${SLOT_LABEL[slot.kind]}. ${slotDetail(slot)}`}
    />
  );
}

/** Progression « n/N pièces validées » avec sa barre. */
export function ProgressSummary({ profile }: { profile: DriverProfileV2 }) {
  const t = useTheme();
  const { done, total, ratio } = documentProgress(profile);
  if (!total) return null;
  const label = `${done}/${total} pièces validées`;
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: t.muted, fontSize: 13 }}>{label}</Text>
        <Text style={{ color: t.muted, fontSize: 13, fontWeight: '700' }}>{Math.round(ratio * 100)} %</Text>
      </View>
      <ProgressBar value={ratio} label={label} />
    </View>
  );
}

export function Hint({ children }: { children: string }) {
  return <Body small muted>{children}</Body>;
}
