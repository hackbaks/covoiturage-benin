import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { getCancellationPolicy } from '../api';
import type { CancellationPolicy } from '../api/types';
import { describeCancellationPolicy } from '../lib/money';
import { Body, Card } from '../ui/kit';
import { Icon } from '../ui/components';
import { Text } from '../ui/Text';
import { MIN_TOUCH, space, useTheme } from '../ui/theme';

/** Ligne repliable « Règles d'annulation » : la politique en vigueur aujourd'hui, présentée avant de réserver. */
export function CancellationRules({ fallback }: { fallback?: CancellationPolicy }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const policy = useQuery({ queryKey: ['cancellation-policy'], queryFn: async () => (await getCancellationPolicy()) ?? null, staleTime: 5 * 60_000 });
  const current = policy.data?.tiers?.length ? policy.data : fallback;
  return (
    <Card accessibilityLabel="Règles d’annulation">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Règles d’annulation"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: space.sm }}
      >
        <Text style={{ flex: 1, color: t.text, fontSize: 16, fontWeight: '600' }}>Règles d’annulation</Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={20} color={t.muted} />
      </Pressable>
      {open && (
        <View style={{ gap: space.xs }}>
          {current ? describeCancellationPolicy(current).map((l) => <Body key={l} small>• {l}</Body>) : <Body small muted>{policy.isPending ? 'Chargement…' : 'Les règles ne sont pas disponibles pour le moment.'}</Body>}
          <Body small muted>Ces règles sont celles en vigueur aujourd’hui ; elles peuvent évoluer. Celles qui s’appliquent à ta réservation sont fixées au moment où tu réserves.</Body>
          <Body small muted>La pénalité ne s’applique qu’à une réservation déjà acceptée par le conducteur.</Body>
        </View>
      )}
    </Card>
  );
}
