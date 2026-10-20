import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { apiErrorMessage, requestReplacementRefund, reservationDetail, searchAlternatives, transferReservation } from '../../src/api';
import type { ReservationDetailV2 } from '../../src/api/stage8-passenger-a';
import { refundableXof } from '../../src/booking/request';
import type { ReplacementOffer } from '../../src/api/types';
import { formatDateTime } from '../../src/lib/datetime';
import { formatRating, formatXof } from '../../src/lib/format';
import { Badge, Banner, Body, Button, Card, Empty, H1, H2, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

function Offer({ o, onAccept, busy }: { o: ReplacementOffer; onAccept: () => void; busy: boolean }) {
  return (
    <Card accessibilityLabel={`Trajet de remplacement ${o.originLabel} vers ${o.destinationLabel}`}>
      <Row wrap>
        <Badge text={`${o.seatsAvailable} place${o.seatsAvailable > 1 ? 's' : ''} restante${o.seatsAvailable > 1 ? 's' : ''}`} tone={o.seatsAvailable > 0 ? 'good' : 'bad'} />
      </Row>
      <Body>{o.originLabel} → {o.destinationLabel}</Body>
      <Body muted>{formatDateTime(o.departureAt)} · {o.driverFirstName ?? 'Conducteur'} · {formatRating(o.driverRating, o.driverRating === null ? 0 : 1)}</Body>
      <Body muted small>Prix : {formatXof(o.fareXof)} par place. Aucun supplément n’est prélevé sans ton accord.</Body>
      <Button title="Accepter ce trajet" onPress={onAccept} loading={busy} disabled={o.seatsAvailable <= 0} />
    </Card>
  );
}

/** « Trajet annulé, voici des alternatives » : 1 à 3 offres ; accepter, demander le remboursement ou contacter le support. */
export default function Replacement() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['alternatives', bookingId], queryFn: () => searchAlternatives(bookingId) });
  // Montant remboursable connu de l'API (facultatif : l'écran fonctionne sans).
  const detail = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) as Promise<ReservationDetailV2> });
  const refundXof = detail.data ? refundableXof(detail.data) : null;
  const [done, setDone] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);

  const after = async (text: string) => {
    setDone({ tone: 'good', text });
    await Promise.all([qc.invalidateQueries({ queryKey: ['reservations'] }), qc.invalidateQueries({ queryKey: ['reservation', bookingId] }), qc.invalidateQueries({ queryKey: ['bookings'] })]);
  };
  const accept = useMutation({
    mutationFn: (offerId: string) => transferReservation(bookingId, offerId),
    onSuccess: () => after('Tu es basculé(e) sur le nouveau trajet. Le conducteur est prévenu.'),
    onError: (e) => setDone({ tone: 'bad', text: apiErrorMessage(e) }),
  });
  const refund = useMutation({
    mutationFn: () => requestReplacementRefund(bookingId),
    onSuccess: () => after('Remboursement intégral demandé. Il est traité sous 24 à 48 heures.'),
    onError: (e) => setDone({ tone: 'bad', text: apiErrorMessage(e) }),
  });

  function confirmRefund() {
    Alert.alert('Demander le remboursement ?', 'Tu seras remboursé(e) intégralement et tu ne seras pas basculé(e) sur un autre trajet.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Demander le remboursement', onPress: () => refund.mutate() },
    ]);
  }

  if (done?.tone === 'good') {
    return (
      <Screen>
        <H1>C’est fait</H1>
        <Banner tone="good">{done.text}</Banner>
        <Button title="Retour à mes réservations" onPress={() => router.replace('/(tabs)/bookings')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>Trajet annulé</H1>
      <Banner tone="warn">Le conducteur a annulé ce trajet. Voici des alternatives proches de ton trajet initial.</Banner>
      {done && <Banner>{done.text}</Banner>}
      <QueryView query={query}>
        {(offers) =>
          offers.length === 0 ? (
            <Empty title="Aucune alternative trouvée" text="Aucun trajet compatible pour le moment. Tu peux demander le remboursement intégral." />
          ) : (
            <View style={{ gap: 12 }}>
              <H2>{offers.length} proposition{offers.length > 1 ? 's' : ''}</H2>
              {offers.map((o) => <Offer key={o.id} o={o} onAccept={() => accept.mutate(o.id)} busy={accept.isPending && accept.variables === o.id} />)}
            </View>
          )
        }
      </QueryView>
      {refundXof !== null && <Body muted>Remboursement intégral : {formatXof(refundXof)}.</Body>}
      <Button title="Demander le remboursement" variant="secondary" onPress={confirmRefund} loading={refund.isPending} />
      <Button title="Contacter le support" variant="quiet" onPress={() => router.push({ pathname: '/incident/new', params: { bookingId, category: 'BOOKING_DISPUTE' } })} />
    </Screen>
  );
}
