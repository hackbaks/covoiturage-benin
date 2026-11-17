'use client';

import { LifeBuoy } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useTripTracking } from '@/components/driver/useTripTracking';
import { Button, ButtonLink } from '@/components/ui/controls';
import { Confirm } from '@/components/ui/Confirm';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, H1, H2, Row, Screen } from '@/components/ui/kit';
import { formatDateTime } from '@/lib/datetime';
import { acceptBooking, completeTrip, getTrip, markNoShow, rejectBooking, shareTrip, startTrip, tripBookings } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';
import { BOOKING_LABELS, bookingTone, displayName, formatXof, TRIP_LABELS, tripTone } from '@/lib/format';
import { shareText } from '@/lib/reservation';

interface Pending {
  title: string;
  message: string;
  action: () => Promise<unknown>;
  destructive?: boolean;
}

const TRACKING_TEXT: Record<'on' | 'denied' | 'error' | 'off', string> = {
  on: 'Ta position est partagée avec les proches qui ont reçu ton lien, tant que cette page reste ouverte et au premier plan.',
  denied: 'Localisation refusée : tes proches ne verront pas ta position. Tu peux l’autoriser dans les réglages du navigateur.',
  error: 'Envoi de la position impossible pour le moment (réseau).',
  off: 'Démarrage du partage de position…',
};

/**
 * Trajet côté conducteur (jumeau de app/driver/trip/[id].tsx du mobile) : demandes et passagers (accepter, refuser, absent), démarrer, terminer,
 * partager. Les boutons vers les écrans non encore construits (messages, signaler, modifier, annuler, urgence) s'ajoutent avec eux.
 */
export function DriverTripDetail({ id }: { id: string }) {
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const bookings = useQuery({ queryKey: ['trip-bookings', id], queryFn: () => tripBookings(id), refetchInterval: 20_000 });
  const tracking = useTripTracking(id, trip.data?.status === 'IN_PROGRESS');
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['trip', id] });
    void qc.invalidateQueries({ queryKey: ['trip-bookings', id] });
    void qc.invalidateQueries({ queryKey: ['my-trips'] });
    void qc.invalidateQueries({ queryKey: ['driver-trips'] });
  };
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => {
      setPending(null);
      refresh();
    },
    onError: (e) => {
      setPending(null);
      setNotice({ tone: 'bad', text: `Action impossible. ${errorMessage(e)}` });
    },
  });

  async function share() {
    setNotice(null);
    try {
      const link = await shareTrip(id);
      if ((await shareText(`Suis mon trajet en direct : ${link.url}`)) === 'copied') setNotice({ tone: 'good', text: 'Lien copié : colle-le dans un message à ton proche.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: `Partage impossible. ${errorMessage(e)}` });
    }
  }

  const ask = (title: string, message: string, action: () => Promise<unknown>, destructive = false) => setPending({ title, message, action, destructive });

  return (
    <Screen>
      <QueryView query={trip}>
        {(t) => (
          <>
            <Row wrap>
              <Badge text={TRIP_LABELS[t.status]} tone={tripTone(t.status)} />
            </Row>
            <H1>
              {t.originLabel} → {t.destinationLabel}
            </H1>
            <Body>{formatDateTime(t.departureAt)}</Body>
            <Body muted>
              {t.seatsTotal - t.seatsAvailable}/{t.seatsTotal} place(s) réservée(s) · {t.fareXof === 0 ? 'gratuit' : `${formatXof(t.fareXof)} par personne`}
            </Body>
            {notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}

            {t.status === 'IN_PROGRESS' ? <Banner tone={tracking === 'on' ? 'good' : 'warn'}>{TRACKING_TEXT[tracking]}</Banner> : null}

            <H2>Demandes et passagers</H2>
            <QueryView query={bookings}>
              {(list) =>
                list.length === 0 ? (
                  <Body muted>Aucune demande pour l’instant.</Body>
                ) : (
                  <section className="ui-screen" aria-label="Demandes et passagers">
                    {list.map((b) => (
                      <Card key={b.id} as="article">
                        <Row wrap>
                          <Body>
                            <strong>{displayName(b.passenger, 'Passager')}</strong>
                          </Body>
                          <Badge text={BOOKING_LABELS[b.status]} tone={bookingTone(b.status)} />
                        </Row>
                        <Body muted>
                          {b.seats} place{b.seats > 1 ? 's' : ''}
                          {b.pickupLabel ? ` · prise en charge : ${b.pickupLabel}` : ''}
                        </Body>
                        {b.status === 'PENDING' ? (
                          <Row wrap>
                            <Button title="Accepter" onClick={() => run.mutate(() => acceptBooking(b.id))} loading={run.isPending} />
                            <Button title="Refuser" variant="secondary" onClick={() => ask('Refuser cette demande ?', 'Le passager sera prévenu.', () => rejectBooking(b.id))} />
                          </Row>
                        ) : null}
                        {b.status === 'PENDING' || b.status === 'ACCEPTED' ? <ButtonLink href={`/app/messages/${b.id}`} title="Messages" variant="secondary" /> : null}
                        {b.status === 'ACCEPTED' && t.status === 'SCHEDULED' ? (
                          <Button title="Passager absent" variant="secondary" onClick={() => ask('Signaler l’absence ?', 'À utiliser si la personne ne s’est pas présentée.', () => markNoShow(b.id))} />
                        ) : null}
                        <ButtonLink href={`/app/signaler?bookingId=${b.id}&tripId=${t.id}&targetId=${b.passenger.id}`} title="Signaler" variant="secondary" />
                      </Card>
                    ))}
                  </section>
                )
              }
            </QueryView>

            {t.status === 'SCHEDULED' ? (
              <>
                <Button title="Démarrer le trajet" onClick={() => ask('Démarrer le trajet ?', 'Les demandes sans réponse expirent. Possible 30 minutes avant le départ.', () => startTrip(id))} />
                <ButtonLink href={`/app/conduire/trajet/${id}/modifier`} title="Modifier le trajet" variant="secondary" />
                <Button title="Partager mon trajet avec un proche" variant="secondary" onClick={() => void share()} />
                <ButtonLink href={`/app/conduire/trajet/${id}/annuler`} title="Annuler le trajet" variant="outline" />
              </>
            ) : null}
            {t.status === 'IN_PROGRESS' ? (
              <>
                <Button title="Terminer le trajet" onClick={() => ask('Terminer le trajet ?', 'Les passagers pourront t’évaluer.', () => completeTrip(id))} />
                <Button title="Partager mon trajet avec un proche" variant="secondary" onClick={() => void share()} />
                <ButtonLink href={`/app/urgence?tripId=${id}`} title="Urgence" variant="danger" icon={LifeBuoy} />
              </>
            ) : null}

            <Confirm open={!!pending} title={pending?.title ?? ''} confirmLabel="Confirmer" danger={pending?.destructive} busy={run.isPending} onConfirm={() => pending && run.mutate(pending.action)} onCancel={() => setPending(null)}>
              {pending?.message as ReactNode}
            </Confirm>
          </>
        )}
      </QueryView>
    </Screen>
  );
}
