import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, cancelReservation, getCancellationPolicy, getQuote, reservationDetail } from '../../src/api';
import type { CancelResult } from '../../src/api/types';
import { formatDateTime } from '../../src/lib/datetime';
import { formatXof } from '../../src/lib/format';
import { describeCancellationPolicy, hoursUntil, refundOnCancel } from '../../src/lib/money';
import { KeyValue } from '../../src/ui/extras';
import { Banner, Body, Button, Card, H1, H2, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { withUuidParams } from '../../src/ui/InvalidLink';

/** « 3 h 20 » ou « 45 min » avant le départ. */
export function hoursLabel(h: number): string {
  if (h <= 0) return 'départ imminent ou dépassé';
  const total = Math.floor(h * 60);
  return total >= 60 ? `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}` : `${total} min`;
}

/** Annulation d'une réservation : pénalité et remboursement affichés AVANT la confirmation. */
function CancelBooking() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) });
  const policy = useQuery({ queryKey: ['cancellation-policy'], queryFn: getCancellationPolicy, staleTime: 5 * 60_000 });
  const quote = useQuery({ queryKey: ['quote', booking.data?.tripId, booking.data?.seats], queryFn: () => getQuote(booking.data!.tripId, booking.data!.seats), enabled: !!booking.data });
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
        <H1>Réservation annulée</H1>
        {result.refund ? (
          <Banner tone="good">
            {formatXof(result.refund.refundXof)} te seront remboursés{result.refund.penaltyXof > 0 ? ` (pénalité retenue : ${formatXof(result.refund.penaltyXof)})` : ''}. Le remboursement est traité sous 24 à 48 heures.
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
          const paid = quote.data?.paymentRequired && b.status !== 'AWAITING_PAYMENT' ? quote.data.passengerPaysXof : 0;
          const outcome = policy.data ? refundOnCancel({ status: b.status, paidXof: paid, hoursBefore: hours, policy: policy.data }) : null;
          return (
            <>
              <H1>Annuler la réservation ?</H1>
              <Body>{b.trip.originLabel} → {b.trip.destinationLabel}</Body>
              <Body muted>{formatDateTime(b.trip.departureAt)} · il reste {hoursLabel(hours)}</Body>

              <Card accessibilityLabel="Remboursement prévu">
                <H2>Ce que tu récupères</H2>
                {b.status === 'AWAITING_PAYMENT' ? (
                  <Body>Tu n’as encore rien payé : l’annulation est gratuite.</Body>
                ) : paid === 0 ? (
                  <Body>Aucun paiement n’a été fait dans l’application pour cette réservation.</Body>
                ) : outcome ? (
                  <>
                    <KeyValue label="Montant payé" value={formatXof(paid)} />
                    <KeyValue label={`Pénalité${outcome.penaltyPct ? ` (${outcome.penaltyPct} %)` : ''}`} value={formatXof(outcome.penaltyXof)} />
                    <KeyValue strong label="Tu seras remboursé(e)" value={formatXof(outcome.refundXof)} />
                    {b.status !== 'ACCEPTED' && <Body small muted>Le conducteur n’a pas encore accepté : aucune pénalité.</Body>}
                  </>
                ) : (
                  <Body muted>{policy.isError ? 'Le barème n’a pas pu être chargé : la pénalité sera calculée par le serveur.' : 'Calcul du remboursement…'}</Body>
                )}
              </Card>

              {policy.data && b.status === 'ACCEPTED' && (
                <Card>
                  <H2>Barème d’annulation</H2>
                  {describeCancellationPolicy(policy.data).map((l) => <Body key={l} small>• {l}</Body>)}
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

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(CancelBooking, ['bookingId'], []);
