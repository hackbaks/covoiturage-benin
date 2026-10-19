import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Share, View } from 'react-native';
import { acceptBooking, apiErrorMessage, completeTrip, getTrip, markNoShow, rejectBooking, shareTrip, startTrip, tripBookings } from '../../../src/api';
import { useTripTracking } from '../../../src/driver/useTripTracking';
import { formatDateTime } from '../../../src/lib/datetime';
import { BOOKING_LABELS, bookingTone, displayName, formatXof, TRIP_LABELS, tripTone } from '../../../src/lib/format';
import { Badge, Banner, Body, Button, Card, H1, H2, Row, Screen } from '../../../src/ui/kit';
import { QueryView } from '../../../src/ui/QueryView';
import { withUuidParams } from '../../../src/ui/InvalidLink';

function DriverTrip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const bookings = useQuery({ queryKey: ['trip-bookings', id], queryFn: () => tripBookings(id), refetchInterval: 20_000 });
  const tracking = useTripTracking(id, trip.data?.status === 'IN_PROGRESS');

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['trip', id] });
    void qc.invalidateQueries({ queryKey: ['trip-bookings', id] });
    void qc.invalidateQueries({ queryKey: ['my-trips'] });
  };
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: refresh,
    onError: (e) => Alert.alert('Action impossible', apiErrorMessage(e)),
  });

  async function share() {
    try {
      const link = await shareTrip(id);
      await Share.share({ message: `Suis mon trajet en direct : ${link.url}` });
    } catch (e) {
      Alert.alert('Partage impossible', apiErrorMessage(e));
    }
  }

  const confirm = (title: string, message: string, action: () => Promise<unknown>, destructive = false) =>
    Alert.alert(title, message, [{ text: 'Annuler', style: 'cancel' }, { text: 'Confirmer', style: destructive ? 'destructive' : 'default', onPress: () => run.mutate(action) }]);

  return (
    <Screen>
      <QueryView query={trip}>
        {(t) => (
          <>
            <Row wrap>
              <Badge text={TRIP_LABELS[t.status]} tone={tripTone(t.status)} />
            </Row>
            <H1>{t.originLabel} → {t.destinationLabel}</H1>
            <Body>{formatDateTime(t.departureAt)}</Body>
            <Body muted>{t.seatsTotal - t.seatsAvailable}/{t.seatsTotal} place(s) réservée(s) · {t.fareXof === 0 ? 'gratuit' : `${formatXof(t.fareXof)} par personne`}</Body>

            {t.status === 'IN_PROGRESS' && (
              <Banner tone={tracking === 'on' ? 'good' : 'warn'}>
                {tracking === 'on' && 'Ta position est partagée avec les proches qui ont reçu ton lien, tant que cet écran reste ouvert.'}
                {tracking === 'denied' && 'Localisation refusée : tes proches ne verront pas ta position. Tu peux l’autoriser dans les réglages.'}
                {tracking === 'error' && 'Envoi de la position impossible pour le moment (réseau).'}
                {tracking === 'off' && 'Démarrage du partage de position…'}
              </Banner>
            )}

            <H2>Demandes et passagers</H2>
            <QueryView query={bookings}>
              {(list) =>
                list.length === 0 ? (
                  <Body muted>Aucune demande pour l’instant.</Body>
                ) : (
                  <View style={{ gap: 12 }}>
                    {list.map((b) => (
                      <Card key={b.id}>
                        <Row wrap>
                          <Body style={{ fontWeight: '700' }}>{displayName(b.passenger, 'Passager')}</Body>
                          <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
                        </Row>
                        <Body muted>{b.seats} place{b.seats > 1 ? 's' : ''}{b.pickupLabel ? ` · prise en charge : ${b.pickupLabel}` : ''}</Body>
                        {b.status === 'PENDING' && (
                          <Row>
                            <View style={{ flex: 1 }}><Button title="Accepter" onPress={() => run.mutate(() => acceptBooking(b.id))} loading={run.isPending} /></View>
                            <View style={{ flex: 1 }}><Button title="Refuser" variant="secondary" onPress={() => confirm('Refuser cette demande ?', 'Le passager sera prévenu.', () => rejectBooking(b.id))} /></View>
                          </Row>
                        )}
                        {(b.status === 'PENDING' || b.status === 'ACCEPTED') && (
                          <Button title="Messages" variant="secondary" onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId: b.id } })} />
                        )}
                        {b.status === 'ACCEPTED' && t.status === 'SCHEDULED' && (
                          <Button title="Passager absent" variant="secondary" onPress={() => confirm('Signaler l’absence ?', 'À utiliser si la personne ne s’est pas présentée.', () => markNoShow(b.id))} />
                        )}
                        <Button title="Signaler" variant="secondary" onPress={() => router.push({ pathname: '/report', params: { bookingId: b.id, tripId: t.id, targetId: b.passenger.id } })} />
                      </Card>
                    ))}
                  </View>
                )
              }
            </QueryView>

            {t.status === 'SCHEDULED' && (
              <>
                <Button title="Démarrer le trajet" onPress={() => confirm('Démarrer le trajet ?', 'Les demandes sans réponse expirent. Possible 30 minutes avant le départ.', () => startTrip(id))} />
                <Button title="Partager mon trajet avec un proche" variant="secondary" onPress={share} />
                <Button title="Modifier le trajet" variant="secondary" onPress={() => router.push({ pathname: '/driver/trip-edit/[id]', params: { id } })} />
                <Button title="Annuler le trajet" variant="danger" onPress={() => router.push({ pathname: '/driver/cancel/[id]', params: { id } })} />
              </>
            )}
            {t.status === 'IN_PROGRESS' && (
              <>
                <Button title="Terminer le trajet" onPress={() => confirm('Terminer le trajet ?', 'Les passagers pourront t’évaluer.', () => completeTrip(id))} />
                <Button title="Partager mon trajet avec un proche" variant="secondary" onPress={share} />
                <Button title="🆘 Urgence" variant="danger" onPress={() => router.push({ pathname: '/sos', params: { tripId: id } })} />
              </>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(DriverTrip, ['id'], []);
