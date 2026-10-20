import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Share, View } from 'react-native';
import { acceptBooking, apiErrorMessage, completeTrip, getTrip, markNoShow, rejectBooking, shareTrip, startTrip, tripBookings, type TripV3 } from '../../../src/api';
import { useTripTracking } from '../../../src/driver/useTripTracking';
import { formatDateTime } from '../../../src/lib/datetime';
import { bookingModeLabel } from '../../../src/lib/booking-mode';
import { formatXof, TRIP_LABELS, tripTone } from '../../../src/lib/format';
import { BookingCard, SeatsBlock } from '../../../src/trips/DriverTripBlocks';
import { othersOf, pendingOf } from '../../../src/trips/driverTrip';
import { formatMoney } from '../../../src/trips/policy';
import { Badge, Banner, Body, Button, H1, H2, Row, Screen } from '../../../src/ui/kit';
import { QueryView } from '../../../src/ui/QueryView';

export default function DriverTrip() {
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
        {(t0) => {
          const t = t0 as TripV3;
          const manual = t.bookingMode === 'MANUAL';
          return (
          <>
            <Row wrap>
              <Badge text={TRIP_LABELS[t.status]} tone={tripTone(t.status)} />
              {t.bookingMode && <Badge text={bookingModeLabel(t.bookingMode)} tone="neutral" />}
            </Row>
            <H1>{t.originLabel} → {t.destinationLabel}</H1>
            <Body>{formatDateTime(t.departureAt)}</Body>
            <Body muted>{t.fareXof === 0 ? 'Gratuit' : `${t.currencyCode ? formatMoney(t.fareXof ?? 0, t.currencyCode) : formatXof(t.fareXof)} par personne`}</Body>
            {t.vehicle && <Body muted>{t.vehicle.brand} {t.vehicle.model}{t.vehicle.plate ? ` · ${t.vehicle.plate}` : ''}</Body>}
            <SeatsBlock trip={t} />

            {t.status === 'IN_PROGRESS' && (
              <Banner tone={tracking === 'on' ? 'good' : 'warn'}>
                {tracking === 'on' && 'Ta position est partagée avec les proches qui ont reçu ton lien, tant que cet écran reste ouvert.'}
                {tracking === 'denied' && 'Localisation refusée : tes proches ne verront pas ta position. Tu peux l’autoriser dans les réglages.'}
                {tracking === 'error' && 'Envoi de la position impossible pour le moment (réseau).'}
                {tracking === 'off' && 'Démarrage du partage de position…'}
              </Banner>
            )}

            <QueryView query={bookings}>
              {(list) => {
                const pending = pendingOf(list);
                const others = othersOf(list);
                const card = (b: (typeof list)[number]) => (
                  <BookingCard
                    key={b.id}
                    booking={b}
                    tripStatus={t.status}
                    tripId={t.id}
                    busy={run.isPending}
                    onAccept={() => run.mutate(() => acceptBooking(b.id))}
                    onReject={() => confirm('Refuser cette demande ?', 'Le passager sera prévenu.', () => rejectBooking(b.id))}
                    onNoShow={() => confirm('Signaler l’absence ?', 'À utiliser si la personne ne s’est pas présentée.', () => markNoShow(b.id))}
                  />
                );
                return (
                  <>
                    {(manual || pending.length > 0) && (
                      <>
                        <H2>{`Demandes en attente${pending.length ? ` (${pending.length})` : ''}`}</H2>
                        {pending.length === 0 ? <Body muted>Aucune demande en attente.</Body> : <View style={{ gap: 12 }}>{pending.map(card)}</View>}
                      </>
                    )}
                    <H2>Passagers</H2>
                    {others.length === 0 && pending.length === 0 && <Body muted>Aucune demande pour l’instant.</Body>}
                    {others.length === 0 && pending.length > 0 && <Body muted>Aucun passager confirmé pour l’instant.</Body>}
                    {others.length > 0 && <View style={{ gap: 12 }}>{others.map(card)}</View>}
                  </>
                );
              }}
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
          );
        }}
      </QueryView>
    </Screen>
  );
}
