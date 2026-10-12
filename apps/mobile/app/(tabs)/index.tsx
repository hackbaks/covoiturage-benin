import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { getDriver, myBookings, httpStatus } from '../../src/api';
import { useAuth } from '../../src/auth/store';
import { formatDateTime } from '../../src/lib/datetime';
import { BOOKING_LABELS, bookingTone, displayName } from '../../src/lib/format';
import { Badge, Body, Button, Card, H1, H2, Row, Screen } from '../../src/ui/kit';

export default function Home() {
  const user = useAuth((s) => s.user);
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: myBookings });
  const driver = useQuery({
    queryKey: ['driver'],
    queryFn: () => getDriver().catch((e) => (httpStatus(e) === 404 || httpStatus(e) === 403 ? null : Promise.reject(e))),
  });

  // Prochain trajet : première réservation acceptée dont le départ est à venir.
  const next = (bookings.data ?? [])
    .filter((b) => b.status === 'ACCEPTED' && b.trip && b.trip.status !== 'COMPLETED' && b.trip.status !== 'CANCELLED')
    .sort((a, b) => new Date(a.trip!.departureAt).getTime() - new Date(b.trip!.departureAt).getTime())[0];
  const isDriver = !!driver.data;

  return (
    <Screen>
      <H1>Bonjour {displayName(user, '')} 👋</H1>
      <Body muted>Tu vas quelque part ? Ne fais pas forcément le trajet seul.</Body>

      <Button title="Je cherche une place" onPress={() => router.push('/search')} />
      <Button title="J’ai une place" variant="secondary" onPress={() => router.push(isDriver ? '/driver/trip-new' : '/driver/apply')} />

      {next?.trip && (
        <>
          <H2>Prochain trajet</H2>
          <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: next.id } })} accessibilityLabel="Ouvrir ma prochaine réservation">
            <Row wrap>
              <Badge text={BOOKING_LABELS[next.status]} tone={bookingTone(next.status)} />
            </Row>
            <Body>{next.trip.originLabel} → {next.trip.destinationLabel}</Body>
            <Body muted>{formatDateTime(next.trip.departureAt)} · avec {displayName(next.trip.driver.user, 'le conducteur')}</Body>
          </Card>
        </>
      )}

      {driver.data && !driver.data.eligibility.eligible && (
        <Card onPress={() => router.push('/(tabs)/drive')} accessibilityLabel="Voir l’état de mon dossier conducteur">
          <H2>Dossier conducteur</H2>
          <Body muted>{driver.data.eligibility.reasons[0] ?? 'Dossier en cours de traitement.'}</Body>
        </Card>
      )}
    </Screen>
  );
}
