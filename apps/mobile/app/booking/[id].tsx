import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Share } from 'react-native';
import { apiErrorMessage, cancelBooking, getTrip, myBookings, shareTrip } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { BOOKING_LABELS, bookingTone, formatXof, TRIP_LABELS, tripTone } from '../../src/lib/format';
import { Badge, Banner, Body, Button, Card, H1, H2, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useState } from 'react';

const LATE_MS = 60 * 60_000;

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: myBookings });
  const booking = bookings.data?.find((b) => b.id === id);
  const trip = useQuery({ queryKey: ['trip', booking?.tripId], queryFn: () => getTrip(booking!.tripId), enabled: !!booking });
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);

  const cancel = useMutation({
    mutationFn: () => cancelBooking(id),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['bookings'] });
      setMessage({ tone: 'good', text: 'Réservation annulée.' });
    },
    onError: (e) => setMessage({ tone: 'bad', text: apiErrorMessage(e) }),
  });

  async function share() {
    if (!booking) return;
    try {
      const link = await shareTrip(booking.tripId);
      // Le lien est affiché une seule fois par l'API : on ouvre directement le partage du téléphone.
      await Share.share({ message: `Suis mon trajet en direct : ${link.url}` });
    } catch (e) {
      setMessage({ tone: 'bad', text: apiErrorMessage(e) });
    }
  }

  function confirmCancel() {
    const late = booking?.trip && new Date(booking.trip.departureAt).getTime() - Date.now() < LATE_MS;
    Alert.alert(
      'Annuler la réservation ?',
      late ? 'Le départ est dans moins d’une heure : une annulation tardive est enregistrée et pèse sur ta fiabilité.' : 'Le conducteur sera prévenu.',
      [{ text: 'Garder', style: 'cancel' }, { text: 'Annuler la réservation', style: 'destructive', onPress: () => cancel.mutate() }],
    );
  }

  return (
    <Screen>
      <QueryView query={bookings}>
        {() =>
          !booking ? (
            <Banner tone="warn">Cette réservation n’existe plus.</Banner>
          ) : (
            <>
              <Row wrap>
                <Badge text={BOOKING_LABELS[booking.status]} tone={bookingTone(booking.status)} />
                {trip.data && <Badge text={TRIP_LABELS[trip.data.status]} tone={tripTone(trip.data.status)} />}
              </Row>
              <H1>{booking.trip?.originLabel} → {booking.trip?.destinationLabel}</H1>
              <Body>{formatDateTime(booking.trip?.departureAt)}</Body>
              {message && <Banner tone={message.tone}>{message.text}</Banner>}

              {booking.status === 'PENDING' && (
                <Banner tone="warn">En attente de la réponse du conducteur{booking.expiresAt ? ` (au plus tard le ${formatDateTime(booking.expiresAt)})` : ''}. Sans réponse, la demande expire.</Banner>
              )}

              <Card>
                <H2>Détails</H2>
                <Body>{booking.seats} place{booking.seats > 1 ? 's' : ''} · {formatXof(booking.trip?.fareXof)} par personne</Body>
                {booking.pickupLabel && <Body muted>Prise en charge : {booking.pickupLabel}</Body>}
                {trip.data?.vehicle && (
                  <Body muted>
                    {trip.data.vehicle.brand} {trip.data.vehicle.model} {trip.data.vehicle.color}
                    {trip.data.vehicle.plate ? ` · plaque ${trip.data.vehicle.plate}` : ''}
                  </Body>
                )}
                {booking.status === 'ACCEPTED' && trip.data?.vehicle?.plate && <Body small muted>Vérifie le véhicule et la plaque avant de monter.</Body>}
              </Card>

              {(booking.status === 'PENDING' || booking.status === 'ACCEPTED') && (
                <Button title="Messages avec le conducteur" onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId: booking.id } })} />
              )}

              {booking.completedAt && <Button title="Évaluer ce trajet" onPress={() => router.push({ pathname: '/review/[bookingId]', params: { bookingId: booking.id } })} />}

              {booking.status === 'ACCEPTED' && trip.data && ['SCHEDULED', 'IN_PROGRESS'].includes(trip.data.status) && (
                <>
                  <Button title="Partager mon trajet avec un proche" variant="secondary" onPress={share} />
                  <Button title="🆘 Urgence" variant="danger" onPress={() => router.push({ pathname: '/sos', params: { tripId: booking.tripId } })} />
                </>
              )}

              {(booking.status === 'PENDING' || booking.status === 'ACCEPTED') && trip.data?.status === 'SCHEDULED' && (
                <Button title="Annuler la réservation" variant="danger" onPress={confirmCancel} loading={cancel.isPending} />
              )}

              {trip.data && (
                <Button
                  title="Signaler un problème"
                  variant="secondary"
                  onPress={() => router.push({ pathname: '/report', params: { bookingId: booking.id, tripId: booking.tripId, targetId: trip.data!.driverId } })}
                />
              )}
            </>
          )
        }
      </QueryView>
    </Screen>
  );
}
