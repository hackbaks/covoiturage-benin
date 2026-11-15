'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Confirm } from '@/components/ui/Confirm';
import { Button, ButtonLink } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, Empty, H1, H2, Row, Screen } from '@/components/ui/kit';
import type { ReplacementOffer } from '@/lib/api-types';
import { formatDateTime } from '@/lib/datetime';
import { requestReplacementRefund, searchAlternatives, transferReservation } from '@/lib/endpoints-pending';
import { errorMessage } from '@/lib/errors';
import { formatRating, formatXof } from '@/lib/format';

function Offer({ o, onAccept, busy }: { o: ReplacementOffer; onAccept: () => void; busy: boolean }) {
  return (
    <Card as="article">
      <Row wrap>
        <Badge text={`${o.seatsAvailable} place${o.seatsAvailable > 1 ? 's' : ''} restante${o.seatsAvailable > 1 ? 's' : ''}`} tone={o.seatsAvailable > 0 ? 'good' : 'bad'} />
      </Row>
      <Body>
        {o.originLabel} → {o.destinationLabel}
      </Body>
      <Body muted>
        {formatDateTime(o.departureAt)} · {o.driverFirstName ?? 'Conducteur'} · {formatRating(o.driverRating, o.driverRating === null ? 0 : 1)}
      </Body>
      <Body muted small>
        Prix : {formatXof(o.fareXof)} par place. Aucun supplément n’est prélevé sans ton accord.
      </Body>
      <Button title="Accepter ce trajet" onClick={onAccept} loading={busy} disabled={o.seatsAvailable <= 0} />
    </Card>
  );
}

/** « Trajet annulé, voici des alternatives » : 1 à 3 offres ; accepter, demander le remboursement ou contacter le support (jumeau de app/replacement/[bookingId].tsx). */
export function Replacement({ bookingId }: { bookingId: string }) {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['alternatives', bookingId], queryFn: () => searchAlternatives(bookingId) });
  const [done, setDone] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);

  const after = async (text: string) => {
    setDone({ tone: 'good', text });
    await Promise.all([qc.invalidateQueries({ queryKey: ['reservations'] }), qc.invalidateQueries({ queryKey: ['reservation', bookingId] })]);
  };
  const accept = useMutation({
    mutationFn: (offerId: string) => transferReservation(bookingId, offerId),
    onSuccess: () => after('Tu es basculé(e) sur le nouveau trajet. Le conducteur est prévenu.'),
    onError: (e) => setDone({ tone: 'bad', text: errorMessage(e) }),
  });
  const refund = useMutation({
    mutationFn: () => requestReplacementRefund(bookingId),
    onSuccess: () => {
      setConfirming(false);
      return after('Remboursement intégral demandé. Il est traité sous 24 à 48 heures.');
    },
    onError: (e) => {
      setConfirming(false);
      setDone({ tone: 'bad', text: errorMessage(e) });
    },
  });

  if (done?.tone === 'good') {
    return (
      <Screen>
        <H1>C’est fait</H1>
        <Banner tone="good">{done.text}</Banner>
        <ButtonLink href="/app/reservations" title="Retour à mes réservations" />
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>Trajet annulé</H1>
      <Banner tone="warn">Le conducteur a annulé ce trajet. Voici des alternatives proches de ton trajet initial.</Banner>
      {done ? <Banner>{done.text}</Banner> : null}
      <QueryView query={query}>
        {(offers) =>
          offers.length === 0 ? (
            <Empty title="Aucune alternative trouvée" text="Aucun trajet compatible pour le moment. Tu peux demander le remboursement intégral." />
          ) : (
            <section className="ui-screen" aria-label="Trajets de remplacement">
              <H2>
                {offers.length} proposition{offers.length > 1 ? 's' : ''}
              </H2>
              {offers.map((o) => (
                <Offer key={o.id} o={o} onAccept={() => accept.mutate(o.id)} busy={accept.isPending && accept.variables === o.id} />
              ))}
            </section>
          )
        }
      </QueryView>
      <Button title="Demander le remboursement" variant="secondary" onClick={() => setConfirming(true)} loading={refund.isPending} />
      <ButtonLink href={`/app/incidents/nouveau?bookingId=${bookingId}&category=BOOKING_DISPUTE`} title="Contacter le support" variant="quiet" />
      <Confirm open={confirming} title="Demander le remboursement ?" confirmLabel="Demander le remboursement" busy={refund.isPending} onConfirm={() => refund.mutate()} onCancel={() => setConfirming(false)}>
        Tu seras remboursé(e) intégralement et tu ne seras pas basculé(e) sur un autre trajet.
      </Confirm>
    </Screen>
  );
}
