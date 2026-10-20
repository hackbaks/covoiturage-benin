import { View } from 'react-native';
import { Icon, tonePair, type IconName } from '../ui/components';
import { Text } from '../ui/Text';
import { radius, space, useTheme } from '../ui/theme';
import type { RequestStep, StepState } from './request';

const ICON: Record<StepState, IconName> = { done: 'check', current: 'clock', todo: 'circle' };
const STATE_LABEL: Record<StepState, string> = { done: 'terminée', current: 'en cours', todo: 'à venir' };

/** Étapes verticales : l'état est porté par l'icône ET par le libellé lu à voix haute, pas par la couleur seule. */
export function StepList({ steps }: { steps: RequestStep[] }) {
  const t = useTheme();
  return (
    <View style={{ gap: space.md }}>
      {steps.map((s) => {
        const pair = tonePair(t, s.state === 'done' ? 'good' : s.state === 'current' ? 'warn' : 'neutral');
        return (
          <View key={s.key} accessible accessibilityLabel={`${s.title}, étape ${STATE_LABEL[s.state]}. ${s.detail}`} style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
            <View style={{ width: 28, height: 28, borderRadius: radius, backgroundColor: pair.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={ICON[s.state]} size={16} color={pair.text} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: s.state === 'todo' ? t.muted : t.text, fontSize: 15, fontWeight: s.state === 'current' ? '700' : '500' }}>{s.title}</Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>{s.detail}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
