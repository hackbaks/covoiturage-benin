import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { ratingSummary } from '../api';
import type { Trip, TripBooking, TripStatus } from '../api/types';
import { remainingMs } from '../lib/countdown';
import { formatTime } from '../lib/datetime';
import { BOOKING_LABELS, bookingTone, displayName } from '../lib/format';
import { Avatar } from '../ui/Avatar';
import { Icon, SeatSegments } from '../ui/components';
import { Badge, Body, Button, Card, H2, Num, Row } from '../ui/kit';
import { Text } from '../ui/Text';
import { space, useFontSet, useTheme } from '../ui/theme';
import { remainingSeatsLabel, seatSummary, trustLine } from './driverTrip';

/** Places réservées / restantes : une case par place (données de l'API), résumé chiffré à droite du titre. */
export function SeatsBlock({ trip }: { trip: Pick<Trip, 'seatsTotal' | 'seatsAvailable'> }) {
  const t = useTheme();
  const s = seatSummary(trip.seatsTotal, trip.seatsAvailable);
  return (
    <Card accessibilityLabel="Occupation des places">
      <Row wrap>
        <View style={{ flex: 1 }}><H2>Occupation des places</H2></View>
        <Num size={14} strong color={t.accentWarm}>{s.booked}/{trip.seatsTotal}</Num>
      </Row>
      <SeatSegments total={trip.seatsTotal} booked={s.booked} label={`${s.booked} place(s) réservée(s) sur ${trip.seatsTotal}`} />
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

/**
 * Une réservation (maquette « Détail du trajet conducteur ») : avatar à initiales, nom, évaluations, places demandées, point de prise
 * en charge ; pour une demande en attente, Refuser (fond atténué) et Accepter (bleu, coche) côte à côte, pleine largeur.
 */
export function BookingCard({ booking: b, tripStatus, tripId, busy, onAccept, onReject, onNoShow }: RequestProps) {
  const t = useTheme();
  const f = useFontSet();
  const left = b.status === 'PENDING' ? remainingMs(b.expiresAt) : null;
  const name = displayName(b.passenger, 'Passager');
  return (
    <Card>
      <Row gap={space.md}>
        <Avatar name={b.passenger.firstName} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: t.text, fontSize: 20, lineHeight: 26, fontWeight: '700', fontFamily: f.headingBold }}>{name}</Text>
          {b.status === 'PENDING' && <PassengerTrust passengerId={b.passenger.id} />}
        </View>
        <View style={{ alignSelf: 'flex-start', backgroundColor: t.accentWarmSoft, borderRadius: 999, paddingHorizontal: space.sm + 2, paddingVertical: 2 }}>
          <Text style={{ color: t.onAccentWarmSoft, fontSize: 12, fontWeight: '700' }}>{b.seats} place{b.seats > 1 ? 's' : ''}</Text>
        </View>
      </Row>
      <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
      {b.pickupLabel ? (
        <View style={{ flexDirection: 'row', gap: space.sm, padding: space.md, backgroundColor: t.surface }}>
          <Icon name="map-pin" size={18} color={t.primary} />
          <Body style={{ flex: 1 }}>{`Prise en charge : ${b.pickupLabel}`}</Body>
        </View>
      ) : null}
      {left !== null && b.expiresAt && <Body small muted>{left === 0 ? 'Délai de réponse dépassé.' : `À traiter avant ${formatTime(b.expiresAt)}.`}</Body>}
      {b.status === 'PENDING' && (
        <Row>
          <View style={{ flex: 1 }}><Button title="Refuser" variant="secondary" onPress={onReject} /></View>
          <View style={{ flex: 1 }}><Button title="Accepter" icon="check" onPress={onAccept} loading={busy} /></View>
        </Row>
      )}
      {(b.status === 'PENDING' || b.status === 'ACCEPTED') && (
        <Button title="Messages" variant="secondary" onPress={() => router.push({ pathname: '/chat/[bookingId]', params: { bookingId: b.id } })} />
      )}
      {b.status === 'ACCEPTED' && tripStatus === 'SCHEDULED' && <Button title="Passager absent" variant="secondary" onPress={onNoShow} />}
      <Button title="Signaler" variant="quiet" onPress={() => router.push({ pathname: '/report', params: { bookingId: b.id, tripId, targetId: b.passenger.id } })} />
    </Card>
  );
}
