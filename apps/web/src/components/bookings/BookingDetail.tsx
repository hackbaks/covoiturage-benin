'use client';

import { LifeBuoy } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink, Chips } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, H1, H2, Row, Screen } from '@/components/ui/kit';
import { useCountdown } from '@/components/ui/useCountdown';
import type { ReservationItem } from '@/lib/api-types';
import { formatCountdown } from '@/lib/countdown';
import { formatDateTime } from '@/lib/datetime';
import { getTrip, shareTrip } from '@/lib/endpoints';
import { changeSeats, reservationDetail } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { BOOKING_LABELS, bookingTone, formatXof, TRIP_LABELS, tripTone } from '@/lib/format';
import { adjustmentMessage, shareText } from '@/lib/reservation';

function SeatsEditor({ b }: { b: ReservationItem }) {
  const qc = useQueryClient();
  const [seats, setSeats] = useState(b.seats);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const change = useMutation({
    mutationFn: () => changeSeats(b.id, seats),
    onSuccess: async (r) => {
      setMessage({ tone: 'good', text: r.changed ? adjustmentMessage(r.paymentAdjustment) : 'Aucun changement.' });
      await qc.invalidateQueries({ queryKey: ['reservation', b.id] });
      await qc.invalidateQueries({ queryKey: ['reservations'] });
    },
    onError: (e) => setMessage({ tone: 'bad', text: errorMessage(e) }),
  });
  return (
    <Card as="section">
      <H2>Modifier le nombre de places</H2>
      <Chips options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} value={seats} onChange={setSeats} label="Nombre de places" />
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
      <Button title="Enregistrer" variant="secondary" onClick={() => change.mutate()} loading={change.isPending} disabled={seats === b.seats} />
      <Body small muted>
        Possible jusqu’à quelques heures avant le départ ; le prix est ajusté selon le nombre de places.
      </Body>
    </Card>
  );
}

/**
 * Détail d'une réservation (jumeau de app/booking/[id].tsx du mobile). Les boutons vers les écrans qui n'existent pas encore côté web
 * (payer, messages, urgence, signalement, remplacement) s'ajoutent avec ces écrans.
 */
export function BookingDetail({ id }: { id: string }) {
  const booking = useQuery({ queryKey: ['reservation', id], queryFn: () => reservationDetail(id) });
  const trip = useQuery({ queryKey: ['trip', booking.data?.tripId], queryFn: () => getTrip(booking.data!.tripId), enabled: !!booking.data });
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const countdown = useCountdown(booking.data && (booking.data.status === 'AWAITING_PAYMENT' || booking.data.status === 'PENDING') ? booking.data.expiresAt : null);

  async function share(tripId: string) {
    setMessage(null);
    try {
      const link = await shareTrip(tripId);
      const result = await shareText(`Suis mon trajet en direct : ${link.url}`);
      if (result === 'copied') setMessage({ tone: 'good', text: 'Lien copié : colle-le dans un message à ton proche.' });
    } catch (e) {
      setMessage({ tone: 'bad', text: errorMessage(e, 'Partage impossible. Réessaie.') });
    }
  }

  return (
    <Screen>
      <QueryView query={booking}>
        {(b) => {
          const upcoming = b.trip.status === 'SCHEDULED';
          const fare = b.trip.fareXof;
          return (
            <>
              <Row wrap>
                <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
                <Badge text={TRIP_LABELS[b.trip.status]} tone={tripTone(b.trip.status)} />
              </Row>
              <H1>
                {b.trip.originLabel} → {b.trip.destinationLabel}
              </H1>
              <Body>{formatDateTime(b.trip.departureAt)}</Body>
              {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}

              {b.status === 'AWAITING_PAYMENT' ? (
                <>
                  <Banner tone={countdown === 0 ? 'bad' : 'warn'}>
                    {countdown === 0
                      ? 'Le délai de paiement est dépassé : la demande va expirer sans rien débiter.'
                      : `En attente de ton paiement${countdown !== null ? ` : il reste ${formatCountdown(countdown)}` : ''}. Le conducteur n’est prévenu qu’après le paiement.`}
                  </Banner>
                  {countdown !== 0 ? <ButtonLink href={`/app/paiement/${b.id}`} title="Payer maintenant" /> : null}
                </>
              ) : null}
              {b.status === 'PENDING' ? (
                <Banner tone="warn">En attente de la réponse du conducteur{b.expiresAt ? ` (au plus tard le ${formatDateTime(b.expiresAt)})` : ''}. Sans réponse, la demande expire et tu es remboursé(e).</Banner>
              ) : null}
              {b.trip.status === 'CANCELLED' && b.status === 'CANCELLED' ? (
                <>
                  <Banner>Le conducteur a annulé ce trajet.</Banner>
                  <ButtonLink href={`/app/remplacement/${b.id}`} title="Voir les trajets de remplacement" />
                </>
              ) : null}

              <Card as="section">
                <H2>Détails</H2>
                <Body>
                  {b.seats} place{b.seats > 1 ? 's' : ''} · {fare === null ? 'prix non indiqué' : fare === 0 ? 'gratuit' : `${formatXof(fare)} par personne`}
                </Body>
                {fare !== null && fare > 0 ? (
                  <Body muted small>
                    Prix du trajet : {formatXof(fare * b.seats)} (commission éventuelle : voir le reçu).
                  </Body>
                ) : null}
                <Body muted>Conducteur : {b.driver.firstName ?? '—'}</Body>
                {b.pickupLabel ? <Body muted>Prise en charge : {b.pickupLabel}</Body> : null}
                {b.vehicle ? (
                  <Body muted>
                    {b.vehicle.brand} {b.vehicle.model} {b.vehicle.color}
                    {trip.data?.vehicle?.plate ? ` · plaque ${trip.data.vehicle.plate}` : ''}
                  </Body>
                ) : null}
                {b.status === 'ACCEPTED' && trip.data?.vehicle?.plate ? (
                  <Body small muted>
                    Vérifie le véhicule et la plaque avant de monter.
                  </Body>
                ) : null}
              </Card>

              {(b.status === 'PENDING' || b.status === 'ACCEPTED') && upcoming ? <SeatsEditor b={b} /> : null}
              {b.status === 'PENDING' || b.status === 'ACCEPTED' ? <ButtonLink href={`/app/messages/${b.id}`} title="Messages avec le conducteur" /> : null}
              {b.completedAt && !b.reviewGiven ? <ButtonLink href={`/app/avis/${b.id}`} title="Évaluer ce trajet" /> : null}
              {b.reviewGiven ? (
                <Body muted small>
                  Tu as évalué ce trajet ({b.reviewGiven.rating}/5).
                </Body>
              ) : null}

              {b.status === 'ACCEPTED' && ['SCHEDULED', 'IN_PROGRESS'].includes(b.trip.status) ? (
                <>
                  <Button title="Partager mon trajet avec un proche" variant="secondary" onClick={() => void share(b.tripId)} />
                  <ButtonLink href={`/app/urgence?tripId=${b.tripId}`} title="Urgence" variant="danger" icon={LifeBuoy} />
                </>
              ) : null}

              {upcoming && ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'].includes(b.status) ? <ButtonLink href={`/app/annulation/${b.id}`} title="Annuler la réservation" variant="danger" /> : null}

              {b.status === 'ACCEPTED' || b.completedAt ? <ButtonLink href={`/app/incidents/nouveau?bookingId=${b.id}&tripId=${b.tripId}`} title="Signaler un incident" variant="secondary" /> : null}
              <ButtonLink href={`/app/signaler?bookingId=${b.id}&tripId=${b.tripId}&targetId=${b.driver.id}`} title="Signaler une personne" variant="secondary" />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
