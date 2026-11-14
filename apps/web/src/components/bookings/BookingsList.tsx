'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Button, ButtonLink, Chips } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Body, Card, Empty, H1, Screen } from '@/components/ui/kit';
import { useCountdown } from '@/components/ui/useCountdown';
import type { ReservationItem } from '@/lib/api-types';
import { BUCKET_LABELS, bucketOf, paidByTrip, type BookingBucket } from '@/lib/bookings';
import { formatCountdown } from '@/lib/countdown';
import { formatDateTime } from '@/lib/datetime';
import { transactionsHistory, reservationHistory } from '@/lib/endpoints-features';
import { BOOKING_LABELS, bookingTone, formatXof } from '@/lib/format';

function PaymentCountdown({ expiresAt }: { expiresAt: string | null }) {
  const ms = useCountdown(expiresAt);
  if (ms === null) return null;
  return (
    <Body small>
      <strong>{ms === 0 ? 'Délai de paiement dépassé' : `Paiement à faire dans ${formatCountdown(ms)}`}</strong>
    </Body>
  );
}

function BookingRow({ b, paid }: { b: ReservationItem; paid: number | undefined }) {
  return (
    <Card as="article">
      <Link href={`/app/reservation/${b.id}`} className="ui-tripcard" aria-label={`Réservation ${b.trip.originLabel} vers ${b.trip.destinationLabel}`}>
        <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
        <Body>
          {b.trip.originLabel} → {b.trip.destinationLabel}
        </Body>
        <Body muted>
          {formatDateTime(b.trip.departureAt)} · {b.driver.firstName ?? 'Conducteur'}
        </Body>
        <Body muted small>
          {b.seats} place{b.seats > 1 ? 's' : ''}
          {paid !== undefined ? ` · payé : ${formatXof(paid)}` : b.trip.fareXof !== null ? ` · prix : ${formatXof(b.trip.fareXof * b.seats)}` : ''}
        </Body>
        {b.status === 'AWAITING_PAYMENT' ? <PaymentCountdown expiresAt={b.expiresAt} /> : null}
      </Link>
      {b.status === 'AWAITING_PAYMENT' ? <ButtonLink href={`/app/paiement/${b.id}`} title="Payer maintenant" /> : null}
    </Card>
  );
}

/** Mes réservations (jumeau de l'onglet Réservations du mobile) : à venir, terminées, annulées. */
export function BookingsList() {
  const [bucket, setBucket] = useState<BookingBucket>('upcoming');
  const query = useQuery({ queryKey: ['reservations'], queryFn: () => reservationHistory({ take: 50 }) });
  const payments = useQuery({ queryKey: ['payments-by-trip'], queryFn: () => transactionsHistory({ type: 'PAYMENT', take: 100 }), retry: false });
  const paid = paidByTrip(payments.data?.items ?? []);

  return (
    <Screen>
      <H1>Mes réservations</H1>
      <Chips options={(Object.keys(BUCKET_LABELS) as BookingBucket[]).map((k) => ({ value: k, label: BUCKET_LABELS[k] }))} value={bucket} onChange={setBucket} label="Filtrer les réservations" />
      <Button
        title="Actualiser"
        variant="quiet"
        loading={query.isRefetching}
        onClick={() => {
          void query.refetch();
          void payments.refetch();
        }}
      />
      <QueryView query={query}>
        {(page) => {
          const items = page.items.filter((b) => bucketOf(b) === bucket);
          return items.length === 0 ? (
            <Empty
              title={page.items.length === 0 ? 'Aucune réservation' : `Aucune réservation ${BUCKET_LABELS[bucket].toLowerCase()}`}
              text="Cherche un trajet et réserve une place."
              action={<ButtonLink href="/app/recherche" title="Chercher un trajet" />}
            />
          ) : (
            <section className="ui-screen" aria-label={`Réservations ${BUCKET_LABELS[bucket].toLowerCase()}`}>
              {items.map((b) => (
                <BookingRow key={b.id} b={b} paid={paid[b.tripId]} />
              ))}
            </section>
          );
        }}
      </QueryView>
    </Screen>
  );
}
