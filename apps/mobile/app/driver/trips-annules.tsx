import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { DRIVER_VEHICLES_KEY, getDriverForVehicles, listSuspensionCancelledTrips } from '../../src/api';
import type { CancelledTripItem } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { isDriverBlocked } from '../../src/lib/driver-status';
import { Icon, InfoPanel, SectionTitle, StatusPill } from '../../src/ui/components';
import { Body, Button, Card, Empty, H1, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { Text } from '../../src/ui/Text';
import { space, useTheme } from '../../src/ui/theme';
import { cancelCauseLabel, cancelledTripsCount, tripRefundLine } from '../../src/vehicles/suspension';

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
        <StatusPill text={cancelCauseLabel(trip.cancelReason)} tone="bad" dot />
      </View>
      <Text style={{ color: t.text, fontSize: 16, fontWeight: '500' }}>{`${trip.originLabel} → ${trip.destinationLabel}`}</Text>
      {trip.cancelledAt ? <Text style={{ color: t.muted, fontSize: 13 }}>{`Annulé le ${formatDateTime(trip.cancelledAt)}`}</Text> : null}
      <Text style={{ color: t.text, fontSize: 14 }}>{tripRefundLine(trip)}</Text>
      <Button
        title="Voir les détails du trajet"
        variant="quiet"
        accessibilityLabel={`Voir les détails du trajet ${trip.originLabel} vers ${trip.destinationLabel}`}
        onPress={() => router.push({ pathname: '/driver/trip/[id]', params: { id: trip.id } })}
      />
    </Card>
  );
}

/**
 * Trajets annulés par blocage du compte (suspension ou pièce expirée), avec la cause et le nombre de passagers remboursés.
 * Les trajets annulés volontairement par le conducteur restent dans l'historique habituel.
 */
export default function CancelledTrips() {
  const trips = useQuery({ queryKey: ['driver-trips', 'cancelled', 'suspension'], queryFn: listSuspensionCancelledTrips });
  const driver = useQuery({ queryKey: DRIVER_VEHICLES_KEY, queryFn: getDriverForVehicles });
  const blocked = isDriverBlocked(driver.data?.status);
  const plates: Record<string, string> = Object.fromEntries((driver.data?.vehicles ?? []).map((v) => [v.id, v.plate]));
  return (
    <Screen>
      <H1>Trajets annulés par blocage</H1>
      {blocked && <InfoPanel icon="info" title="Compte bloqué">À la suspension du compte, les trajets à venir sont annulés automatiquement et les passagers prévenus.</InfoPanel>}
      <QueryView query={trips}>
        {(items) =>
          items.length === 0 ? (
            <Empty title="Aucun trajet annulé par blocage" text="Les trajets annulés parce que ton compte a été suspendu ou qu’une pièce a expiré apparaissent ici. Ceux que tu annules toi-même restent dans ton historique." />
          ) : (
            <>
              <SectionTitle title="Annulations" aside={cancelledTripsCount(items.length)} />
              <View style={{ gap: space.md }}>
                {items.map((trip) => (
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
