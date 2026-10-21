import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { reservationHistory, transactionsHistory } from '../../src/api';
import type { ReservationItem } from '../../src/api/types';
import { BUCKET_LABELS, BookingBucket, bucketOf, paidByTrip } from '../../src/lib/bookings';
import { formatCountdown } from '../../src/lib/countdown';
import { formatDateTime } from '../../src/lib/datetime';
import { BOOKING_LABELS, bookingTone, formatXof } from '../../src/lib/format';
import { Badge, Body, Button, Card, Chips, Empty, PageTitle } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useCountdown } from '../../src/ui/useCountdown';
import { useTheme } from '../../src/ui/theme';

function PaymentCountdown({ expiresAt }: { expiresAt: string | null }) {
  const ms = useCountdown(expiresAt);
  if (ms === null) return null;
  return <Body small style={{ fontWeight: '700' }}>{ms === 0 ? 'Délai de paiement dépassé' : `Paiement à faire dans ${formatCountdown(ms)}`}</Body>;
}

function Row({ b, paid }: { b: ReservationItem; paid: number | undefined }) {
  return (
    <Card onPress={() => router.push({ pathname: '/booking/[id]', params: { id: b.id } })} accessibilityLabel={`Réservation ${b.trip.originLabel} vers ${b.trip.destinationLabel}`}>
      <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
      <Body>{b.trip.originLabel} → {b.trip.destinationLabel}</Body>
      <Body muted>{formatDateTime(b.trip.departureAt)} · {b.driver.firstName ?? 'Conducteur'}</Body>
      <Body muted small>{b.seats} place{b.seats > 1 ? 's' : ''}{paid !== undefined ? ` · payé : ${formatXof(paid)}` : b.trip.fareXof !== null ? ` · prix : ${formatXof(b.trip.fareXof * b.seats)}` : ''}</Body>
      {b.status === 'AWAITING_PAYMENT' && <PaymentCountdown expiresAt={b.expiresAt} />}
      {b.status === 'AWAITING_PAYMENT' && <Button title="Payer maintenant" onPress={() => router.push({ pathname: '/payment/[bookingId]', params: { bookingId: b.id } })} />}
    </Card>
  );
}

export default function Bookings() {
  const t = useTheme();
  const [bucket, setBucket] = useState<BookingBucket>('upcoming');
  const query = useQuery({ queryKey: ['reservations'], queryFn: () => reservationHistory({ take: 50 }) });
  const payments = useQuery({ queryKey: ['payments-by-trip'], queryFn: () => transactionsHistory({ type: 'PAYMENT', take: 100 }), retry: false });
  const paid = paidByTrip(payments.data?.items ?? []);

  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => { void query.refetch(); void payments.refetch(); }} />}
    >
      <PageTitle eyebrow="Réservation">Mes réservations</PageTitle>
      <Chips options={(Object.keys(BUCKET_LABELS) as BookingBucket[]).map((k) => ({ value: k, label: BUCKET_LABELS[k] }))} value={bucket} onChange={setBucket} label="Filtrer les réservations" />
      <Button title="Mes transactions" variant="quiet" onPress={() => router.push('/transactions')} />
      <QueryView query={query}>
        {(page) => {
          const items = page.items.filter((b) => bucketOf(b) === bucket);
          return items.length === 0 ? (
            <Empty
              title={page.items.length === 0 ? 'Aucune réservation' : `Aucune réservation ${BUCKET_LABELS[bucket].toLowerCase()}`}
              text="Cherche un trajet et réserve une place."
              action={<Button title="Chercher un trajet" onPress={() => router.push('/search')} />}
            />
          ) : (
            <View style={{ gap: 12 }}>{items.map((b) => <Row key={b.id} b={b} paid={paid[b.tripId]} />)}</View>
          );
        }}
      </QueryView>
    </ScrollView>
  );
}
