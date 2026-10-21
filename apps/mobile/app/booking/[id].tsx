import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Share } from 'react-native';
import { apiErrorMessage, changeSeats, getTrip, reservationDetail, shareTrip } from '../../src/api';
import { reservationCurrency } from '../../src/booking/currency';
import type { ReservationDetailB, TripB } from '../../src/api/stage8-passenger-b';
import type { ReservationItem } from '../../src/api/types';
import { cancelCauseMessage, cancelFollowUp, parseCancelCause } from '../../src/booking/cancelCause';
import { cancelledByDriver, refundableXof, refundDone, requestSteps } from '../../src/booking/request';
import { StepList } from '../../src/booking/StepList';
import { bookingModeLabel } from '../../src/lib/booking-mode';
import { formatCountdown } from '../../src/lib/countdown';
import { formatDateTime } from '../../src/lib/datetime';
import { BOOKING_LABELS, bookingTone, TRIP_LABELS, tripTone } from '../../src/lib/format';
import { formatMoney } from '../../src/search/money';
import { Avatar } from '../../src/ui/Avatar';
import { IconCircle } from '../../src/ui/components';
import { Badge, Banner, Body, Button, Card, Chips, H2, PageTitle, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useCountdown } from '../../src/ui/useCountdown';

/** Message clair pour l'ajustement du paiement après un changement de places. */
export function adjustmentMessage(adj: { deltaXof: number; handled: boolean } | null, currencyCode?: string | null): string {
  if (!adj || adj.deltaXof === 0) return 'Nombre de places modifié.';
  const amount = formatMoney(Math.abs(adj.deltaXof), currencyCode);
  const what = adj.deltaXof > 0 ? `un complément de ${amount} est dû` : `${amount} te seront remboursés`;
  return `Nombre de places modifié : ${what}.${adj.handled ? '' : ' L’ajustement du paiement sera traité par l’équipe.'}`;
}

function SeatsEditor({ b, currencyCode }: { b: ReservationItem; currencyCode?: string | null }) {
  const qc = useQueryClient();
  const [seats, setSeats] = useState(b.seats);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const change = useMutation({
    mutationFn: () => changeSeats(b.id, seats),
    onSuccess: async (r) => {
      setMessage({ tone: 'good', text: r.changed ? adjustmentMessage(r.paymentAdjustment, currencyCode) : 'Aucun changement.' });
      await qc.invalidateQueries({ queryKey: ['reservation', b.id] });
      await qc.invalidateQueries({ queryKey: ['reservations'] });
    },
    onError: (e) => setMessage({ tone: 'bad', text: apiErrorMessage(e) }),
  });
  return (
    <Card accessibilityLabel="Modifier le nombre de places">
      <H2>Modifier le nombre de places</H2>
      <Chips options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} value={seats} onChange={setSeats} label="Nombre de places" />
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
      <Button title="Enregistrer" variant="secondary" onPress={() => change.mutate()} loading={change.isPending} disabled={seats === b.seats} />
      <Body small muted>Possible jusqu’à quelques heures avant le départ ; le prix est ajusté selon le nombre de places.</Body>
    </Card>
  );
}

export default function BookingDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const booking = useQuery({ queryKey: ['reservation', id], queryFn: () => reservationDetail(id) as Promise<ReservationDetailB> });
  const trip = useQuery({ queryKey: ['trip', booking.data?.tripId], queryFn: () => getTrip(booking.data!.tripId), enabled: !!booking.data && !reservationCurrency(booking.data) });
  // Devise fournie par la réservation ; repli sur le trajet si l'API ne la donne pas.
  const currency = reservationCurrency(booking.data) ?? (trip.data as TripB | undefined)?.currencyCode;
  const money = (v: number) => formatMoney(v, currency);
  const [message, setMessage] = useState<string | null>(null);
  const countdown = useCountdown(booking.data && (booking.data.status === 'AWAITING_PAYMENT' || booking.data.status === 'PENDING') ? booking.data.expiresAt : null);

  async function share(tripId: string) {
    try {
      const link = await shareTrip(tripId);
      await Share.share({ message: `Suis mon trajet en direct : ${link.url}` });
    } catch (e) {
      setMessage(apiErrorMessage(e));
    }
  }

  return (
    <Screen>
      <QueryView query={booking}>
        {(b) => {
          const upcoming = b.trip.status === 'SCHEDULED';
          const cancellable = upcoming && ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'].includes(b.status);
          const fare = b.trip.fareXof;
          return (
            <>
              <Row wrap>
                <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
                <Badge text={TRIP_LABELS[b.trip.status]} tone={tripTone(b.trip.status)} />
              </Row>
              <PageTitle eyebrow="Réservation">{b.trip.originLabel} → {b.trip.destinationLabel}</PageTitle>
              <Body>{formatDateTime(b.trip.departureAt)}</Body>
              {message && <Banner>{message}</Banner>}

              {b.status === 'AWAITING_PAYMENT' && (
                <>
                  <Banner tone={countdown === 0 ? 'bad' : 'warn'}>
                    {countdown === 0 ? 'Le délai de paiement est dépassé : la demande va expirer sans rien débiter.' : `En attente de ton paiement${countdown !== null ? ` : il reste ${formatCountdown(countdown)}` : ''}. Le conducteur n’est prévenu qu’après le paiement.`}
                  </Banner>
                  {countdown !== 0 && <Button title="Payer maintenant" onPress={() => router.push({ pathname: '/payment/[bookingId]', params: { bookingId: b.id } })} />}
                </>
              )}
              {b.status === 'PENDING' && (
                <>
                  <Banner tone="warn">En attente de la réponse du conducteur{b.expiresAt ? ` (au plus tard le ${formatDateTime(b.expiresAt)})` : ''}. Sans réponse, la demande expire et tu es remboursé(e).</Banner>
                  <Card accessibilityLabel="Progression de la demande">
                    <Row wrap>
                      <H2>Progression</H2>
                      <Badge text="Étape 2 sur 3" tone="neutral" />
                    </Row>
                    {b.bookingModeSnapshot && <Body small muted>Mode de réservation : {bookingModeLabel(b.bookingModeSnapshot)}</Body>}
                    <StepList steps={requestSteps(b, countdown)} />
                  </Card>
                </>
              )}
              {b.trip.status === 'CANCELLED' && b.status === 'CANCELLED' && (
                <>
                  <Banner tone="warn">{cancelCauseMessage(parseCancelCause(b.cancelCause))}</Banner>
                  {cancelledByDriver(b) && (
                    <Card accessibilityLabel="Que faire maintenant">
                      <H2>Que faire maintenant ?</H2>
                      <Body>{refundDone(b) ? 'Ton remboursement a été effectué.' : 'Choisis un trajet de remplacement, ou demande le remboursement.'}</Body>
                      {(refundableXof(b) !== null || refundDone(b)) && <Body muted>{cancelFollowUp({ refundXof: refundableXof(b), refundDone: refundDone(b) }, money)}</Body>}
                    </Card>
                  )}
                  {!refundDone(b) && <Button title="Voir les trajets de remplacement" onPress={() => router.push({ pathname: '/replacement/[bookingId]', params: { bookingId: b.id } })} />}
                </>
              )}

              <Card>
                <H2>Détails</H2>
                <Body>{b.seats} place{b.seats > 1 ? 's' : ''} · {fare === null ? 'prix non indiqué' : fare === 0 ? 'gratuit' : `${money(fare)} par personne`}</Body>
                {fare !== null && fare > 0 && <Body muted small>Prix du trajet : {money(fare * b.seats)} (commission éventuelle : voir le reçu).</Body>}
                <Row gap={12}>
                  <Avatar name={b.driver.firstName} size={40} />
                  <Body muted style={{ flex: 1 }}>Conducteur : {b.driver.firstName ?? '—'}</Body>
                </Row>
                {b.pickupLabel && <Body muted>Prise en charge : {b.pickupLabel}</Body>}
                {b.vehicle && (
                  <Row gap={12}>
                    <IconCircle name="truck" tint="blue" size={40} />
                    <Body muted style={{ flex: 1 }}>{b.vehicle.brand} {b.vehicle.model} {b.vehicle.color}{trip.data?.vehicle?.plate ? ` · plaque ${trip.data.vehicle.plate}` : ''}</Body>
                  </Row>
                )}
                {b.status === 'ACCEPTED' && trip.data?.vehicle?.plate && <Body small muted>Vérifie le véhicule et la plaque avant de monter.</Body>}
              </Card>

              {(b.status === 'PENDING' || b.status === 'ACCEPTED') && upcoming && <SeatsEditor b={b} currencyCode={currency} />}

              {(b.status === 'PENDING' || b.status === 'ACCEPTED') && (
                <Button title="Messages avec le conducteur" onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId: b.id } })} />
              )}
              {b.completedAt && !b.reviewGiven && <Button title="Évaluer ce trajet" onPress={() => router.push({ pathname: '/review/[bookingId]', params: { bookingId: b.id } })} />}
              {b.reviewGiven && <Body muted small>Tu as évalué ce trajet ({b.reviewGiven.rating}/5).</Body>}

              {b.status === 'ACCEPTED' && ['SCHEDULED', 'IN_PROGRESS'].includes(b.trip.status) && (
                <>
                  <Button title="Partager mon trajet avec un proche" variant="secondary" onPress={() => void share(b.tripId)} />
                  <Button title="🆘 Urgence" variant="danger" onPress={() => router.push({ pathname: '/sos', params: { tripId: b.tripId } })} />
                </>
              )}

              {cancellable && <Button title={b.status === 'PENDING' ? 'Annuler ma demande' : 'Annuler la réservation'} variant="danger" onPress={() => router.push({ pathname: '/cancel/[bookingId]', params: { bookingId: b.id } })} />}

              {(b.status === 'ACCEPTED' || !!b.completedAt) && (
                <Button title="Signaler un incident" variant="secondary" onPress={() => router.push({ pathname: '/incident/new', params: { bookingId: b.id, tripId: b.tripId } })} />
              )}
              <Button title="Signaler une personne" variant="secondary" onPress={() => router.push({ pathname: '/report', params: { bookingId: b.id, tripId: b.tripId, targetId: b.driver.id } })} />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
