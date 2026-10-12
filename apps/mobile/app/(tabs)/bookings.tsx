import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { RefreshControl, ScrollView, View } from 'react-native';
import { myBookings } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { BOOKING_LABELS, bookingTone, displayName } from '../../src/lib/format';
import { Badge, Body, Button, Card, Empty, H1 } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useTheme } from '../../src/ui/theme';

export default function Bookings() {
  const t = useTheme();
  const query = useQuery({ queryKey: ['bookings'], queryFn: myBookings });
  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}
    >
      <H1>Mes réservations</H1>
      <QueryView query={query}>
        {(bookings) =>
          bookings.length === 0 ? (
            <Empty title="Aucune réservation" text="Cherche un trajet et demande une place." action={<Button title="Chercher un trajet" onPress={() => router.push('/search')} />} />
          ) : (
            <View style={{ gap: 12 }}>
              {bookings.map((b) => (
                <Card key={b.id} onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} accessibilityLabel={`Réservation ${b.trip?.originLabel ?? ''} vers ${b.trip?.destinationLabel ?? ''}`}>
                  <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
                  <Body>{b.trip ? `${b.trip.originLabel} → ${b.trip.destinationLabel}` : 'Trajet'}</Body>
                  {b.trip && <Body muted>{formatDateTime(b.trip.departureAt)} · {displayName(b.trip.driver.user, 'Conducteur')}</Body>}
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
    </ScrollView>
  );
}
