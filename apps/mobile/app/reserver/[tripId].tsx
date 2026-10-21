import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { getTrip } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { BOOKING_MODE_HELP } from '../../src/lib/booking-mode';
import { parseMode, reservationOutcome } from '../../src/search/mode';
import { Icon } from '../../src/ui/components';
import { Eyebrow } from '../../src/ui/Eyebrow';
import { Banner, Body, Button, Card, H1, Screen } from '../../src/ui/kit';
import { Text } from '../../src/ui/Text';
import { space, useTheme } from '../../src/ui/theme';

/** Fin de la réservation (maquette C8) : le message dépend de l'état réel (confirmée ou demande envoyée). */
export default function ReservationDone() {
  const t = useTheme();
  const { tripId, bookingId, status, mode } = useLocalSearchParams<{ tripId: string; bookingId?: string; status?: string; mode?: string }>();
  const trip = useQuery({ queryKey: ['trip', tripId], queryFn: () => getTrip(tripId), enabled: !!tripId });
  const parsed = parseMode(mode);
  const outcome = reservationOutcome(status, parsed);
  return (
    <Screen>
      <View accessibilityRole="summary" style={{ gap: space.sm }}>
        <Icon name={outcome.tone === 'good' ? 'check-circle' : 'send'} size={32} color={outcome.tone === 'good' ? t.status.success.text : t.status.warning.text} />
        <Eyebrow>Réservation</Eyebrow>
        <H1>{outcome.title}</H1>
        <Body>{outcome.text}</Body>
      </View>
      {trip.data && (
        <Card accessibilityLabel="Trajet réservé">
          <Text style={{ color: t.text, fontSize: 16, fontWeight: '600' }}>{trip.data.originLabel} → {trip.data.destinationLabel}</Text>
          <Body muted>{formatDateTime(trip.data.departureAt)}</Body>
        </Card>
      )}
      {parsed && status !== 'ACCEPTED' && <Banner tone="warn">{BOOKING_MODE_HELP[parsed]}</Banner>}
      {bookingId ? (
        <Button title="Voir ma réservation" onPress={() => router.replace({ pathname: '/booking/[id]', params: { id: bookingId } })} />
      ) : (
        <Button title="Mes réservations" onPress={() => router.replace('/(tabs)/bookings')} />
      )}
    </Screen>
  );
}
