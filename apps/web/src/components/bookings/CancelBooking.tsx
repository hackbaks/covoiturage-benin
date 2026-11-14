'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/controls';
import { KeyValue } from '@/components/ui/extras';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, Card, H1, H2, Screen } from '@/components/ui/kit';
import type { CancelResult } from '@/lib/api-types';
import { hoursLabel } from '@/lib/cancel';
import { formatDateTime } from '@/lib/datetime';
import { cancelReservation, getCancellationPolicy, getQuote, reservationDetail } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { formatXof } from '@/lib/format';
import { describeCancellationPolicy, hoursUntil, refundOnCancel } from '@/lib/money';

/** Annulation d'une réservation (jumeau de app/cancel/[bookingId].tsx du mobile) : pénalité et remboursement affichés AVANT la confirmation. */
export function CancelBooking({ bookingId }: { bookingId: string }) {
  const router = useRouter();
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
      await Promise.all([qc.invalidateQueries({ queryKey: ['reservation', bookingId] }), qc.invalidateQueries({ queryKey: ['reservations'] })]);
    },
    onError: (e) => setError(errorMessage(e)),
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
        <ButtonLink href="/app/reservations" title="Retour à mes réservations" />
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
              <Body>
                {b.trip.originLabel} → {b.trip.destinationLabel}
              </Body>
              <Body muted>
                {formatDateTime(b.trip.departureAt)} · il reste {hoursLabel(hours)}
              </Body>

              <Card as="section">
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
                    {b.status !== 'ACCEPTED' ? (
                      <Body small muted>
                        Le conducteur n’a pas encore accepté : aucune pénalité.
                      </Body>
                    ) : null}
                  </>
                ) : (
                  <Body muted>{policy.isError ? 'Le barème n’a pas pu être chargé : la pénalité sera calculée par le serveur.' : 'Calcul du remboursement…'}</Body>
                )}
              </Card>

              {policy.data && b.status === 'ACCEPTED' ? (
                <Card as="section">
                  <H2>Barème d’annulation</H2>
                  {describeCancellationPolicy(policy.data).map((l) => (
                    <Body key={l} small>
                      • {l}
                    </Body>
                  ))}
                </Card>
              ) : null}

              {error ? <Banner>{error}</Banner> : null}
              <Button
                title="Confirmer l’annulation"
                variant="danger"
                onClick={() => {
                  setError(null);
                  cancel.mutate();
                }}
                loading={cancel.isPending}
              />
              <Button title="Garder ma réservation" variant="secondary" onClick={() => router.back()} />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
