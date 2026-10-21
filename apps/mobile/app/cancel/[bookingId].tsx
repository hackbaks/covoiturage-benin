import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, cancelReservation, getCancellationPolicy, getQuote, reservationDetail } from '../../src/api';
import type { QuoteB, ReservationDetailB } from '../../src/api/stage8-passenger-b';
import { reservationCurrency } from '../../src/booking/currency';
import type { CancelResult } from '../../src/api/types';
import { buildFrozenTierRows, buildTierRows, hasFrozenPolicy } from '../../src/booking/cancellation';
import { formatDateTime } from '../../src/lib/datetime';
import { hoursUntil, refundOnCancel } from '../../src/lib/money';
import { formatMoney } from '../../src/search/money';
import { StatusPill } from '../../src/ui/components';
import { KeyValue } from '../../src/ui/extras';
import { Banner, Body, Button, Card, H2, PageTitle, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

/** « 3 h 20 » ou « 45 min » avant le départ. */
export function hoursLabel(h: number): string {
  if (h <= 0) return 'départ imminent ou dépassé';
  const total = Math.floor(h * 60);
  return total >= 60 ? `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}` : `${total} min`;
}

/** Annulation d'une réservation : pénalité et remboursement affichés AVANT la confirmation. */
export default function CancelBooking() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) as Promise<ReservationDetailB> });
  const frozenPolicy = booking.data?.cancellationPolicy;
  // Repli : le barème en vigueur n'est chargé que si le serveur ne donne pas les règles figées de la réservation.
  const policy = useQuery({ queryKey: ['cancellation-policy'], queryFn: getCancellationPolicy, staleTime: 5 * 60_000, enabled: booking.isSuccess && !hasFrozenPolicy(frozenPolicy) });
  const quote = useQuery({ queryKey: ['quote', booking.data?.tripId, booking.data?.seats], queryFn: () => getQuote(booking.data!.tripId, booking.data!.seats), enabled: !!booking.data });
  // Devise de la réservation ; repli sur le devis si l'API ne la donne pas.
  const money = (v: number) => formatMoney(v, reservationCurrency(booking.data) ?? (quote.data as QuoteB | undefined)?.currencyCode);
  const [result, setResult] = useState<CancelResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cancel = useMutation({
    mutationFn: () => cancelReservation(bookingId),
    onSuccess: async (r) => {
      setResult(r);
      await Promise.all([qc.invalidateQueries({ queryKey: ['reservation', bookingId] }), qc.invalidateQueries({ queryKey: ['reservations'] }), qc.invalidateQueries({ queryKey: ['bookings'] })]);
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  if (result) {
    return (
      <Screen>
        <PageTitle eyebrow="Annulation">Réservation annulée</PageTitle>
        {result.refund ? (
          <Banner tone="good">
            {money(result.refund.refundXof)} te seront remboursés{result.refund.penaltyXof > 0 ? ` (pénalité retenue : ${money(result.refund.penaltyXof)})` : ''}.
          </Banner>
        ) : (
          <Banner tone="good">Ta réservation est annulée. Aucun paiement à rembourser.</Banner>
        )}
        <Button title="Retour à mes réservations" onPress={() => router.replace('/(tabs)/bookings')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <QueryView query={booking}>
        {(b) => {
          const hours = hoursUntil(b.trip.departureAt);
          // Montant réellement payé quand l'API le donne (détail de la réservation) ; sinon celui du devis.
          const quoted = quote.data?.paymentRequired && b.status !== 'AWAITING_PAYMENT' ? quote.data.passengerPaysXof : 0;
          const paid = b.payment !== undefined ? (b.payment?.paidXof ?? 0) : quoted;
          const awaitingDriver = b.status === 'PENDING';
          const frozen = hasFrozenPolicy(b.cancellationPolicy) ? b.cancellationPolicy : null;
          const outcome = !frozen && policy.data ? refundOnCancel({ status: b.status, paidXof: paid, hoursBefore: hours, policy: policy.data }) : null;
          // Avec les règles figées, le montant remboursé est celui du serveur : aucune estimation locale.
          const serverRefund = frozen ? frozen.refundIfCancelledNowXof : null;
          return (
            <>
              <PageTitle eyebrow="Annulation">{awaitingDriver ? 'Annuler ma demande ?' : 'Annuler la réservation ?'}</PageTitle>
              <Body>{b.trip.originLabel} → {b.trip.destinationLabel}</Body>
              <Body muted>{formatDateTime(b.trip.departureAt)} · il reste {hoursLabel(hours)}</Body>

              <Card accessibilityLabel="Remboursement prévu">
                <H2>Si j’annule maintenant</H2>
                {b.status === 'AWAITING_PAYMENT' ? (
                  <Body>Tu n’as encore rien payé : l’annulation est gratuite.</Body>
                ) : paid === 0 ? (
                  <Body>Aucun paiement n’a été fait dans l’application pour cette réservation.</Body>
                ) : frozen ? (
                  serverRefund !== null ? (
                    <>
                      <KeyValue numeric label="Montant payé" value={money(paid)} />
                      <KeyValue numeric label="Montant retenu" value={money(Math.max(0, paid - serverRefund))} />
                      <KeyValue numeric strong label="Tu seras remboursé(e)" value={money(serverRefund)} />
                      {b.status !== 'ACCEPTED' && <Body small muted>Le conducteur n’a pas encore accepté : aucune pénalité.</Body>}
                    </>
                  ) : (
                    <Body muted>Le montant du remboursement sera calculé par le serveur au moment de l’annulation.</Body>
                  )
                ) : outcome ? (
                  <>
                    <KeyValue numeric label="Montant payé" value={money(paid)} />
                    <KeyValue numeric label={`Pénalité${outcome.penaltyPct ? ` (${outcome.penaltyPct} %)` : ''}`} value={money(outcome.penaltyXof)} />
                    <KeyValue numeric strong label="Tu seras remboursé(e)" value={money(outcome.refundXof)} />
                    {b.status !== 'ACCEPTED' && <Body small muted>Le conducteur n’a pas encore accepté : aucune pénalité.</Body>}
                  </>
                ) : (
                  <Body muted>{policy.isError ? 'Le barème n’a pas pu être chargé : la pénalité sera calculée par le serveur.' : 'Calcul du remboursement…'}</Body>
                )}
              </Card>

              {frozen && b.status !== 'AWAITING_PAYMENT' && (
                <Card accessibilityLabel="Règles d’annulation de ta réservation">
                  <H2>Règles d’annulation de ta réservation</H2>
                  <Body small muted>Ces règles sont celles du jour de ta réservation.{typeof frozen.version === 'number' ? ` (version ${frozen.version})` : ''}</Body>
                  {buildFrozenTierRows(frozen, { paidXof: paid > 0 ? paid : null, highlight: b.status === 'ACCEPTED' }).map((row) => (
                    <Card key={row.key} accessibilityLabel={`${row.window} : ${row.label}${row.active ? ', palier actuel' : ''}`}>
                      <Row wrap>
                        <Body style={{ fontWeight: row.active ? '700' : '400' }}>{row.window}</Body>
                        {row.active && <StatusPill text="Palier actuel" tone="warn" dot />}
                      </Row>
                      <Body small>{row.label}{row.refundXof !== null ? ` · remboursé : ${money(row.refundXof)}` : ''}</Body>
                    </Card>
                  ))}
                  {b.status !== 'ACCEPTED' && <Body small muted>Aucune retenue tant que le conducteur n’a pas accepté ta demande.</Body>}
                </Card>
              )}

              {!frozen && policy.data && b.status === 'ACCEPTED' && (
                <Card accessibilityLabel="Barème d’annulation en vigueur">
                  <H2>Barème d’annulation en vigueur</H2>
                  <Body small muted>Montants calculés sur le barème actuellement publié. Le montant définitif est fixé par le serveur selon les règles enregistrées pour cette réservation.</Body>
                  {buildTierRows(policy.data, { departureAt: b.trip.departureAt, hoursBefore: hours, paidXof: paid > 0 ? paid : null }).map((row) => (
                    <Card key={row.key} accessibilityLabel={`${row.label}${row.active ? ', palier actuel' : ''}`}>
                      <Row wrap>
                        <Body>{row.label}</Body>
                        {row.active && <StatusPill text="Palier actuel" tone="warn" dot />}
                      </Row>
                      <Body small muted>{row.window}</Body>
                      <Body small>{row.penaltyPct === 0 ? 'Aucune retenue' : `${row.penaltyPct} % retenus`}{row.refundXof !== null ? ` · remboursé : ${money(row.refundXof)}` : ''}</Body>
                    </Card>
                  ))}
                </Card>
              )}

              {error && <Banner>{error}</Banner>}
              <Button title="Confirmer l’annulation" variant="danger" onPress={() => { setError(null); cancel.mutate(); }} loading={cancel.isPending} />
              <Button title="Garder ma réservation" variant="secondary" onPress={() => router.back()} />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
