import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { listIncidents } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { INCIDENT_CATEGORIES, INCIDENT_STATUS_LABELS, incidentTone } from '../../src/lib/labels';
import { Badge, Body, Button, Card, Empty, H1, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

/** Mes signalements et leur état d'avancement. */
export default function Incidents() {
  const query = useQuery({ queryKey: ['incidents'], queryFn: listIncidents });
  return (
    <Screen>
      <H1>Mes signalements</H1>
      <QueryView query={query}>
        {(items) =>
          items.length === 0 ? (
            <Empty title="Aucun signalement" text="Tu peux signaler un incident depuis une réservation confirmée." />
          ) : (
            <View style={{ gap: 12 }}>
              {items.map((i) => (
                <Card key={i.id} onPress={() => router.push({ pathname: '/incident/[id]', params: { id: i.id } })} accessibilityLabel={`Signalement ${INCIDENT_CATEGORIES.find((c) => c.value === i.category)?.label ?? ''}`}>
                  <Badge text={INCIDENT_STATUS_LABELS[i.status] ?? i.status} tone={incidentTone(i.status)} />
                  <Body>{INCIDENT_CATEGORIES.find((c) => c.value === i.category)?.label ?? i.category}</Body>
                  <Body muted small>{i.description.length > 120 ? `${i.description.slice(0, 117)}…` : i.description}</Body>
                  <Body muted small>{formatDateTime(i.createdAt)}</Body>
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
      <Button title="Nouveau signalement" variant="secondary" onPress={() => router.push('/incident/new')} />
    </Screen>
  );
}
