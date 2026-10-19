import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, createReservation, getQuote, getReputation, getTrip } from '../../src/api';
import type { SearchResult } from '../../src/api/types';
import { formatDateTime } from '../../src/lib/datetime';
import { searchHintKey } from '../../src/lib/search';
import { CompatibilityBlock, DriverBlock, PoliciesBlock, QuoteBlock, VehicleBlock } from '../../src/trips/TripDetailBlocks';
import { Badge, Banner, Body, Button, Card, Chips, H1, H2, Row, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useLiveSeats } from '../../src/ui/TripCard';
import { withUuidParams } from '../../src/ui/InvalidLink';

function TripDetail() {
  const { id, seats: seatsParam } = useLocalSearchParams<{ id: string; seats?: string }>();
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const reputation = useQuery({ queryKey: ['reputation', trip.data?.driverId], queryFn: () => getReputation(trip.data!.driverId), enabled: !!trip.data });
  const [seats, setSeats] = useState(Math.min(4, Math.max(1, Number(seatsParam) || 1)));
  const [pickup, setPickup] = useState('');
  const [error, setError] = useState<string | null>(null);
  const quote = useQuery({ queryKey: ['quote', id, seats], queryFn: () => getQuote(id, seats), enabled: !!trip.data && trip.data.status === 'SCHEDULED' });
  const live = useLiveSeats(id, trip.data?.seatsAvailable ?? 0);
  const hint = qc.getQueryData<SearchResult>(searchHintKey(id));

  const book = useMutation({
    mutationFn: () => createReservation({ tripId: id, seats, pickupLabel: pickup.trim() || undefined }),
    onSuccess: async (b) => {
      await qc.invalidateQueries({ queryKey: ['bookings'] });
      await qc.invalidateQueries({ queryKey: ['reservations'] });
      // Un trajet payant attend le paiement avant d'être transmis au conducteur.
      if (b.status === 'AWAITING_PAYMENT') router.replace({ pathname: '/payment/[bookingId]', params: { bookingId: b.id } });
      else router.replace({ pathname: '/booking/[id]', params: { id: b.id } });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  return (
    <Screen>
      <QueryView query={trip}>
        {(t) => {
          const open = t.status === 'SCHEDULED' && live.seats > 0;
          return (
            <>
              <H1>{t.originLabel} → {t.destinationLabel}</H1>
              <Body>{formatDateTime(t.departureAt)}</Body>
              <Row wrap>
                <Badge text={open ? `${live.seats} place${live.seats > 1 ? 's' : ''} restante${live.seats > 1 ? 's' : ''}` : 'Complet'} tone={open ? 'good' : 'bad'} />
                {t.status === 'DRAFT' && <Badge text="Brouillon" tone="neutral" />}
              </Row>

              <QuoteBlock quote={quote.data} loading={quote.isPending && quote.fetchStatus !== 'idle'} />
              <CompatibilityBlock hint={hint} />
              <VehicleBlock vehicle={t.vehicle} />
              <DriverBlock
                trip={t}
                summary={{
                  rating: reputation.data?.rating ?? t.driver?.rating,
                  ratingCount: reputation.data?.ratingCount ?? t.driver?.ratingCount ?? 0,
                  completedTrips: reputation.data?.completedTripsAsDriver,
                  comments: reputation.data?.comments ?? [],
                }}
              />
              {t.notes && <Card><Body>{t.notes}</Body></Card>}
              <PoliciesBlock quote={quote.data} trip={t} />

              {open ? (
                <Card>
                  <H2>Réserver</H2>
                  <Body>Nombre de places</Body>
                  <Chips options={Array.from({ length: Math.min(4, live.seats) }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} value={seats} onChange={setSeats} label="Nombre de places" />
                  <TextField label="Où veux-tu être pris(e) en charge ? (facultatif)" value={pickup} onChangeText={setPickup} placeholder="Carrefour, station…" maxLength={120} hint="Choisis un lieu public plutôt que ton domicile." />
                  {error && <Banner>{error}</Banner>}
                  <Button
                    title={quote.data?.paymentRequired ? 'Continuer vers le paiement' : 'Envoyer la demande'}
                    onPress={() => { setError(null); book.mutate(); }}
                    loading={book.isPending}
                  />
                  <Body small muted>
                    {quote.data?.paymentRequired
                      ? 'Tu paies par Mobile Money à l’étape suivante. Le montant reste en sécurité tant que le trajet n’a pas eu lieu ; le conducteur répond ensuite à ta demande.'
                      : 'Le conducteur a un délai pour répondre ; ta place n’est confirmée qu’à son acceptation.'}
                  </Body>
                </Card>
              ) : (
                <Banner tone="warn">Ce trajet n’est plus disponible à la réservation.</Banner>
              )}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(TripDetail, ['id'], []);
