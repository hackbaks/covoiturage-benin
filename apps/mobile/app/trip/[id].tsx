import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, createBooking, getReputation, getTrip, httpStatus } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { formatRating, formatXof } from '../../src/lib/format';
import { Badge, Banner, Body, Button, Card, Chips, H1, H2, Row, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

export default function TripDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const reputation = useQuery({ queryKey: ['reputation', trip.data?.driverId], queryFn: () => getReputation(trip.data!.driverId), enabled: !!trip.data });
  const [seats, setSeats] = useState(1);
  const [pickup, setPickup] = useState('');
  const [error, setError] = useState<string | null>(null);

  const book = useMutation({
    mutationFn: () => createBooking({ tripId: id, seats, pickupLabel: pickup.trim() || undefined }),
    onSuccess: async (b) => {
      await qc.invalidateQueries({ queryKey: ['bookings'] });
      router.replace({ pathname: '/booking/[id]', params: { id: b.id } });
    },
    onError: (e) => setError(httpStatus(e) === 409 ? `${apiErrorMessage(e)}` : apiErrorMessage(e)),
  });

  return (
    <Screen>
      <QueryView query={trip}>
        {(t) => (
          <>
            <H1>{t.originLabel} → {t.destinationLabel}</H1>
            <Body>{formatDateTime(t.departureAt)}</Body>
            <Row wrap>
              <Badge text={`${t.seatsAvailable} place${t.seatsAvailable > 1 ? 's' : ''} disponible${t.seatsAvailable > 1 ? 's' : ''}`} tone={t.seatsAvailable > 0 ? 'good' : 'bad'} />
              <Body style={{ fontWeight: '700' }}>{formatXof(t.fareXof)}</Body>
              <Body muted small>par personne</Body>
            </Row>

            <Card>
              <H2>Conducteur</H2>
              <Row wrap>
                <Body>{t.driver?.firstName ?? 'Conducteur'}</Body>
                {t.driver?.verified && <Badge text="Dossier vérifié" tone="good" />}
              </Row>
              <Body muted small>{formatRating(reputation.data?.rating ?? t.driver?.rating, reputation.data?.ratingCount ?? t.driver?.ratingCount ?? 0)}</Body>
              {reputation.data && <Body muted small>{reputation.data.completedTripsAsDriver} trajet(s) effectué(s) comme conducteur</Body>}
              {reputation.data?.comments.slice(0, 2).map((c, i) => <Body key={i} small>« {c.comment} »</Body>)}
              {t.vehicle && <Body muted>{t.vehicle.brand} {t.vehicle.model} · {t.vehicle.color}</Body>}
              <Body small muted>La plaque s’affiche après acceptation de ta demande.</Body>
            </Card>

            {t.notes && <Card><Body>{t.notes}</Body></Card>}

            {t.status === 'SCHEDULED' && t.seatsAvailable > 0 ? (
              <Card>
                <H2>Demander une place</H2>
                <Body>Nombre de places</Body>
                <Chips options={Array.from({ length: Math.min(4, t.seatsAvailable) }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} value={seats} onChange={setSeats} label="Nombre de places" />
                <TextField label="Où veux-tu être pris(e) en charge ? (facultatif)" value={pickup} onChangeText={setPickup} placeholder="Carrefour, station…" maxLength={120} hint="Choisis un lieu public plutôt que ton domicile." />
                {error && <Banner>{error}</Banner>}
                <Button title="Envoyer la demande" onPress={() => { setError(null); book.mutate(); }} loading={book.isPending} />
                <Body small muted>Tu ne paies rien dans l’application. Le conducteur a un délai pour répondre ; ta place n’est confirmée qu’à son acceptation.</Body>
              </Card>
            ) : (
              <Banner tone="warn">Ce trajet n’est plus disponible à la réservation.</Banner>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
