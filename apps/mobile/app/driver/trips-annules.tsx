import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { DRIVER_VEHICLES_KEY, getDriverForVehicles, listCancelledTrips } from '../../src/api';
import type { CancelledTripItem } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { isDriverBlocked } from '../../src/lib/driver-status';
import { Icon, InfoPanel, SectionTitle, StatusPill } from '../../src/ui/components';
import { Body, Button, Card, Empty, H1, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { Text } from '../../src/ui/Text';
import { space, useTheme } from '../../src/ui/theme';

function CancelledCard({ trip, plate }: { trip: CancelledTripItem; plate?: string }) {
  const t = useTheme();
  return (
    <Card>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <Icon name="clock" size={16} color={t.muted} />
            <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{formatDateTime(trip.departureAt)}</Text>
          </View>
          {plate ? <Text style={{ color: t.muted, fontSize: 13 }}>{`Véhicule ${plate}`}</Text> : null}
        </View>
        <StatusPill text="Annulé" tone="bad" dot />
      </View>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: '500' }}>{`${trip.originLabel} → ${trip.destinationLabel}`}</Text>
      <Button
        title="Voir les détails du trajet"
        variant="quiet"
        accessibilityLabel={`Voir les détails du trajet ${trip.originLabel} vers ${trip.destinationLabel}`}
        onPress={() => router.push({ pathname: '/driver/trip/[id]', params: { id: trip.id } })}
      />
    </Card>
  );
}

/** Trajets du conducteur au statut « annulé ». L'API n'indique ni la cause de chaque annulation ni les remboursements : rien de cela n'est affiché. */
export default function CancelledTrips() {
  const trips = useQuery({ queryKey: ['driver-trips', 'cancelled'], queryFn: listCancelledTrips });
  const driver = useQuery({ queryKey: DRIVER_VEHICLES_KEY, queryFn: getDriverForVehicles });
  const blocked = isDriverBlocked(driver.data?.status);
  const plates: Record<string, string> = Object.fromEntries((driver.data?.vehicles ?? []).map((v) => [v.id, v.plate]));
  return (
    <Screen>
      <H1>Trajets annulés</H1>
      {blocked && <InfoPanel icon="info" title="Compte bloqué">À la suspension du compte, les trajets à venir sont annulés automatiquement et les passagers prévenus.</InfoPanel>}
      <QueryView query={trips}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty title="Aucun trajet annulé" text="Les trajets que tu annules, ou qui sont annulés avec ton compte, apparaissent ici." />
          ) : (
            <>
              <SectionTitle title="Annulations" aside={`${page.total} trajet(s)`} />
              <View style={{ gap: space.md }}>
                {page.items.map((trip) => (
                  <CancelledCard key={trip.id} trip={trip} plate={trip.vehicleId ? plates[trip.vehicleId] : undefined} />
                ))}
              </View>
            </>
          )
        }
      </QueryView>
      {blocked && <Button title="Voir mon compte" variant="secondary" onPress={() => router.push('/driver/suspendu')} />}
      <Button title="Contacter le support" variant={blocked ? 'quiet' : 'secondary'} onPress={() => router.push({ pathname: '/incident/new', params: { category: 'OTHER' } })} />
      {blocked && driver.data?.status === 'EXPIRED' && <Body small muted>Pour rétablir ton compte, mets tes pièces à jour.</Body>}
      {blocked && driver.data?.status === 'EXPIRED' && <Button title="Mettre mes pièces à jour" onPress={() => router.push('/driver/pieces' as Href)} />}
    </Screen>
  );
}
