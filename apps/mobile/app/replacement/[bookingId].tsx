import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { apiErrorMessage, getTrip, requestReplacementRefund, reservationDetail, searchAlternativesB, transferReservation } from '../../src/api';
import type { ReplacementOfferB, ReservationDetailB, TripB } from '../../src/api/stage8-passenger-b';
import { reservationCurrency } from '../../src/booking/currency';
import { cancelCauseMessage, parseCancelCause } from '../../src/booking/cancelCause';
import { refundableXof } from '../../src/booking/request';
import { formatDateTime } from '../../src/lib/datetime';
import { formatRating } from '../../src/lib/format';
import { formatMoney } from '../../src/search/money';
import { Avatar } from '../../src/ui/Avatar';
import { SectionTitle } from '../../src/ui/components';
import { Badge, Banner, Body, Button, Card, Empty, PageTitle, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

function Offer({ o, onAccept, busy, currencyCode: fallbackCurrency }: { o: ReplacementOfferB; onAccept: () => void; busy: boolean; currencyCode?: string | null }) {
  const currencyCode = o.currencyCode || fallbackCurrency;
  return (
    <Card accessibilityLabel={`Trajet de remplacement ${o.originLabel} vers ${o.destinationLabel}`}>
      <Row wrap>
        <Badge text={`${o.seatsAvailable} place${o.seatsAvailable > 1 ? 's' : ''} restante${o.seatsAvailable > 1 ? 's' : ''}`} tone={o.seatsAvailable > 0 ? 'good' : 'bad'} />
      </Row>
      <Body>{o.originLabel} → {o.destinationLabel}</Body>
      <Row gap={12}>
        <Avatar name={o.driverFirstName} size={40} />
        <Body muted style={{ flex: 1 }}>{formatDateTime(o.departureAt)} · {o.driverFirstName ?? 'Conducteur'} · {formatRating(o.driverRating, o.driverRating === null ? 0 : 1)}</Body>
      </Row>
      <Body muted small>Prix : {o.fareXof === null ? 'non indiqué' : formatMoney(o.fareXof, currencyCode)} par place. Aucun supplément n’est prélevé sans ton accord.</Body>
      <Button title="Accepter ce trajet" onPress={onAccept} loading={busy} disabled={o.seatsAvailable <= 0} />
    </Card>
  );
}

/** « Trajet annulé, voici des alternatives » : 1 à 3 offres ; accepter, demander le remboursement ou contacter le support. */
export default function Replacement() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['alternatives', bookingId], queryFn: () => searchAlternativesB(bookingId) });
  // Montant remboursable connu de l'API (facultatif : l'écran fonctionne sans).
  const detail = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) as Promise<ReservationDetailB> });
  // Repli : devise du trajet initial, seulement si la réservation ne la donne pas (chaque proposition porte la sienne).
  const trip = useQuery({ queryKey: ['trip', detail.data?.tripId], queryFn: () => getTrip(detail.data!.tripId), enabled: !!detail.data && !reservationCurrency(detail.data) });
  const currency = reservationCurrency(detail.data) ?? (trip.data as TripB | undefined)?.currencyCode;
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
    onSuccess: () => after('Remboursement intégral demandé.'),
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
        <PageTitle eyebrow="Remplacement">C’est fait</PageTitle>
        <Banner tone="good">{done.text}</Banner>
        <Button title="Retour à mes réservations" onPress={() => router.replace('/(tabs)/bookings')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageTitle eyebrow="Remplacement">Trajet annulé</PageTitle>
      <Banner tone="warn">{cancelCauseMessage(parseCancelCause(detail.data?.cancelCause))} Voici des alternatives proches de ton trajet initial.</Banner>
      {done && <Banner>{done.text}</Banner>}
      <QueryView query={query}>
        {(offers) =>
          offers.length === 0 ? (
            <Empty title="Aucune alternative trouvée" text="Aucun trajet compatible pour le moment. Tu peux demander le remboursement intégral." />
          ) : (
            <View style={{ gap: 12 }}>
              <SectionTitle title={`${offers.length} proposition${offers.length > 1 ? 's' : ''}`} />
              {offers.map((o) => <Offer key={o.id} o={o} currencyCode={currency} onAccept={() => accept.mutate(o.id)} busy={accept.isPending && accept.variables === o.id} />)}
            </View>
          )
        }
      </QueryView>
      {refundXof !== null && <Body muted>Remboursement intégral : {formatMoney(refundXof, currency)}.</Body>}
      <Button title="Demander le remboursement" variant="secondary" onPress={confirmRefund} loading={refund.isPending} />
      <Button title="Contacter le support" variant="quiet" onPress={() => router.push({ pathname: '/incident/new', params: { bookingId, category: 'BOOKING_DISPUTE' } })} />
    </Screen>
  );
}
