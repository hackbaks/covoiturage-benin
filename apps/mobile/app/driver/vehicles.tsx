import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { listMyVehicles } from '../../src/api';
import { VEHICLE_VERIFICATION_LABELS, vehicleTone } from '../../src/lib/labels';
import { Badge, Body, Button, Card, Empty, H1, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

/** Mes véhicules et leur statut de vérification. */
export default function Vehicles() {
  const query = useQuery({ queryKey: ['vehicles'], queryFn: listMyVehicles });
  return (
    <Screen>
      <H1>Mes véhicules</H1>
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="Aucun véhicule" text="Ajoute ton véhicule avec des photos pour proposer des trajets." />
          ) : (
            <View style={{ gap: 12 }}>
              {list.map((v) => (
                <Card key={v.id} onPress={() => router.push({ pathname: '/driver/vehicle/[id]', params: { id: v.id } })} accessibilityLabel={`Véhicule ${v.brand} ${v.model}`}>
                  <Row wrap>
                    <Badge text={VEHICLE_VERIFICATION_LABELS[v.verification ?? 'PENDING']} tone={vehicleTone(v.verification ?? 'PENDING')} />
                    {v.active === false && <Badge text="Désactivé" tone="neutral" />}
                  </Row>
                  <Body>{v.brand} {v.model} · {v.color}</Body>
                  <Body muted small>{v.plate} · {v.seats} place(s) passagers</Body>
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
      <Button title="Ajouter un véhicule" onPress={() => router.push('/driver/vehicle-new')} />
    </Screen>
  );
}
