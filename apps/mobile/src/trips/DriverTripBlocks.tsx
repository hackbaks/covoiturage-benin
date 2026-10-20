import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { ratingSummary } from '../api';
import type { Trip, TripBooking, TripStatus } from '../api/types';
import { remainingMs } from '../lib/countdown';
import { formatTime } from '../lib/datetime';
import { BOOKING_LABELS, bookingTone, displayName } from '../lib/format';
import { Badge, Body, Button, Card, H2, Row } from '../ui/kit';
import { ProgressBar } from '../ui/components';
import { remainingSeatsLabel, seatSummary, trustLine } from './driverTrip';

/** Places réservées / restantes avec barre d'occupation. */
export function SeatsBlock({ trip }: { trip: Pick<Trip, 'seatsTotal' | 'seatsAvailable'> }) {
  const s = seatSummary(trip.seatsTotal, trip.seatsAvailable);
  return (
    <Card accessibilityLabel="Occupation des places">
      <H2>Occupation des places</H2>
      <ProgressBar value={s.ratio} label={`${s.booked} place(s) réservée(s) sur ${trip.seatsTotal}`} />
      <Body>{s.booked}/{trip.seatsTotal} réservée{s.booked > 1 ? 's' : ''} · {remainingSeatsLabel(s.remaining)}</Body>
    </Card>
  );
}

/** Résumé de confiance du passager : note moyenne et nombre d'évaluations (`GET /users/:id/rating-summary`). */
export function PassengerTrust({ passengerId }: { passengerId: string }) {
  const q = useQuery({ queryKey: ['rating-summary', passengerId], queryFn: () => ratingSummary(passengerId), staleTime: 5 * 60_000, retry: false });
  return <Body small muted>{q.isLoading ? 'Chargement des évaluations…' : trustLine(q.data)}</Body>;
}

interface RequestProps {
  booking: TripBooking;
  tripStatus: TripStatus;
  tripId: string;
  busy: boolean;
  onAccept: () => void;
  onReject: () => void;
  onNoShow: () => void;
}

/** Une réservation : pour une demande en attente, résumé de confiance + Accepter / Refuser ; actions habituelles conservées. */
export function BookingCard({ booking: b, tripStatus, tripId, busy, onAccept, onReject, onNoShow }: RequestProps) {
  const left = b.status === 'PENDING' ? remainingMs(b.expiresAt) : null;
  return (
    <Card>
      <Row wrap>
        <Body style={{ fontWeight: '700' }}>{displayName(b.passenger, 'Passager')}</Body>
        <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
      </Row>
      {b.status === 'PENDING' && <PassengerTrust passengerId={b.passenger.id} />}
      <Body muted>{b.seats} place{b.seats > 1 ? 's' : ''}{b.pickupLabel ? ` · prise en charge : ${b.pickupLabel}` : ''}</Body>
      {left !== null && b.expiresAt && <Body small muted>{left === 0 ? 'Délai de réponse dépassé.' : `À traiter avant ${formatTime(b.expiresAt)}.`}</Body>}
      {b.status === 'PENDING' && (
        <Row>
          <View style={{ flex: 1 }}><Button title="Accepter" onPress={onAccept} loading={busy} /></View>
          <View style={{ flex: 1 }}><Button title="Refuser" variant="secondary" onPress={onReject} /></View>
        </Row>
      )}
      {(b.status === 'PENDING' || b.status === 'ACCEPTED') && (
        <Button title="Messages" variant="secondary" onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId: b.id } })} />
      )}
      {b.status === 'ACCEPTED' && tripStatus === 'SCHEDULED' && <Button title="Passager absent" variant="secondary" onPress={onNoShow} />}
      <Button title="Signaler" variant="secondary" onPress={() => router.push({ pathname: '/report', params: { bookingId: b.id, tripId, targetId: b.passenger.id } })} />
    </Card>
  );
}
