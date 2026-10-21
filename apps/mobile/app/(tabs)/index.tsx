import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { getDriver, httpStatus, listNotifications, reservationHistory } from '../../src/api';
import { useAuth } from '../../src/auth/store';
import { formatDateTime } from '../../src/lib/datetime';
import { BOOKING_LABELS, bookingTone, displayName } from '../../src/lib/format';
import { nextPaymentDue } from '../../src/lib/bookings';
import { formatCountdown } from '../../src/lib/countdown';
import { DemoBanner } from '../../src/ui/extras';
import { SectionTitle } from '../../src/ui/components';
import { Eyebrow } from '../../src/ui/Eyebrow';
import { Badge, Body, Button, Card, H1, H2, Row, Screen } from '../../src/ui/kit';
import { useCountdown } from '../../src/ui/useCountdown';

export default function Home() {
  const user = useAuth((s) => s.user);
  const bookings = useQuery({ queryKey: ['reservations'], queryFn: () => reservationHistory({ take: 50 }) });
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: listNotifications, retry: false });
  const unread = (notifications.data ?? []).filter((n) => n.readAt === null && n.archivedAt === null).length;
  const due = nextPaymentDue(bookings.data?.items ?? []);
  const dueMs = useCountdown(due?.expiresAt);
  const driver = useQuery({
    queryKey: ['driver'],
    queryFn: () => getDriver().catch((e) => (httpStatus(e) === 404 || httpStatus(e) === 403 ? null : Promise.reject(e))),
  });

  // Prochain trajet : première réservation acceptée dont le départ est à venir.
  const next = (bookings.data?.items ?? [])
    .filter((b) => b.status === 'ACCEPTED' && b.trip.status !== 'COMPLETED' && b.trip.status !== 'CANCELLED')
    .sort((a, b) => new Date(a.trip.departureAt).getTime() - new Date(b.trip.departureAt).getTime())[0];
  const isDriver = !!driver.data;

  return (
    <Screen>
      <DemoBanner />
      <Row wrap>
        <View style={{ flex: 1, gap: 4 }}><Eyebrow>Accueil</Eyebrow><H1>Bonjour {displayName(user, '')}</H1></View>
        <Button title={unread > 0 ? `Notifications (${unread})` : 'Notifications'} variant="outline" accessibilityLabel={unread > 0 ? `Notifications, ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'} onPress={() => router.push('/notifications')} />
      </Row>
      <Body muted>Tu vas quelque part ? Ne fais pas forcément le trajet seul.</Body>

      <Button title="Je cherche une place" onPress={() => router.push('/search')} />
      <Button title="J’ai une place" variant="secondary" onPress={() => router.push(isDriver ? '/driver/trip-new' : '/driver/apply')} />

      {due && dueMs !== null && dueMs > 0 && (
        <Card onPress={() => router.push({ pathname: '/payment/[bookingId]', params: { bookingId: due.id } })} accessibilityLabel="Payer ma réservation">
          <Badge text="Paiement en attente" tone="warn" />
          <Body>Il te reste {formatCountdown(dueMs)} pour payer ta réservation.</Body>
        </Card>
      )}

      {next && (
        <>
          <SectionTitle title="Prochain trajet" />
          <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: next.id } })} accessibilityLabel="Ouvrir ma prochaine réservation">
            <Row wrap>
              <Badge text={BOOKING_LABELS[next.status]} tone={bookingTone(next.status)} />
            </Row>
            <Body>{next.trip.originLabel} → {next.trip.destinationLabel}</Body>
            <Body muted>{formatDateTime(next.trip.departureAt)} · avec {displayName(next.driver, 'le conducteur')}</Body>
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
