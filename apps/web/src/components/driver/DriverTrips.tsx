'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink, Chips } from '@/components/ui/controls';
import { Confirm } from '@/components/ui/Confirm';
import { KeyValue } from '@/components/ui/extras';
import { Badge, Banner, Body, Card, Empty, H1, H2, Row, Screen } from '@/components/ui/kit';
import { QueryView } from '@/components/ui/QueryView';
import type { DriverTripItem } from '@/lib/api-types';
import { formatDateTime } from '@/lib/datetime';
import { archiveTrip, deleteTrip, listMyTrips, myPayouts, publishTrip, tripsHistory } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { formatXof, TRIP_LABELS, tripTone } from '@/lib/format';
import { grossEstimate, visibleTrips, type TripsTab } from '@/lib/my-trips';

type Action = 'publish' | 'archive' | 'delete';

function TripRow({ t, tab, onAction, busy }: { t: DriverTripItem; tab: TripsTab; onAction: (kind: Action, t: DriverTripItem) => void; busy: boolean }) {
  const gross = grossEstimate(t);
  return (
    <Card as="article">
      <Row wrap>
        <Badge text={TRIP_LABELS[t.status]} tone={tripTone(t.status)} />
        {t.full ? <Badge text="Complet" tone="warn" /> : null}
      </Row>
      <Body>
        {t.originLabel} → {t.destinationLabel}
      </Body>
      <Body muted>
        {formatDateTime(t.departureAt)} · {t.fareXof === null ? 'prix à définir' : t.fareXof === 0 ? 'gratuit' : `${formatXof(t.fareXof)} par passager`}
      </Body>
      <Body muted small>
        {t.seatsTotal - t.seatsAvailable}/{t.seatsTotal} place(s) réservée(s){t.passengerCount !== undefined ? ` · ${t.passengerCount} passager(s)` : ''}
      </Body>
      {gross !== null ? <Body small>Revenu brut estimé : {formatXof(gross)} (avant commission)</Body> : null}
      {tab === 'drafts' ? <Button title="Publier" onClick={() => onAction('publish', t)} loading={busy} /> : null}
      {tab === 'drafts' || (tab === 'upcoming' && t.status === 'SCHEDULED') ? <ButtonLink href={`/app/conduire/trajet/${t.id}/modifier`} title="Modifier" variant="secondary" /> : null}
      {tab === 'upcoming' ? <ButtonLink href={`/app/conduire/trajet/${t.id}`} title="Ouvrir" variant="secondary" /> : null}
      {tab === 'past' && t.status !== 'ARCHIVED' ? <Button title="Archiver" variant="secondary" onClick={() => onAction('archive', t)} loading={busy} /> : null}
      {t.status === 'DRAFT' || t.status === 'SCHEDULED' ? <Button title="Supprimer" variant="danger" onClick={() => onAction('delete', t)} disabled={busy} /> : null}
    </Card>
  );
}

/** « Mes trajets » du conducteur : à venir, passés (avec revenus), brouillons (jumeau de app/driver/trips.tsx). */
export function DriverTrips() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<TripsTab>('upcoming');
  const [toDelete, setToDelete] = useState<DriverTripItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upcoming = useQuery({ queryKey: ['driver-trips', 'upcoming'], queryFn: () => listMyTrips({ scope: 'upcoming' }), enabled: tab === 'upcoming' });
  const drafts = useQuery({ queryKey: ['driver-trips', 'drafts'], queryFn: () => listMyTrips({ status: 'DRAFT' }), enabled: tab === 'drafts' });
  const past = useQuery({ queryKey: ['driver-trips', 'past'], queryFn: () => tripsHistory({ scope: 'past' }), enabled: tab === 'past' });
  const payouts = useQuery({ queryKey: ['payouts-summary'], queryFn: () => myPayouts(1), enabled: tab === 'past' });
  const query = tab === 'upcoming' ? upcoming : tab === 'drafts' ? drafts : past;

  const act = useMutation<unknown, unknown, { kind: Action; id: string }>({
    mutationFn: ({ kind, id }) => (kind === 'publish' ? publishTrip(id) : kind === 'archive' ? archiveTrip(id) : deleteTrip(id)),
    onSuccess: () => {
      setError(null);
      setToDelete(null);
      void qc.invalidateQueries({ queryKey: ['driver-trips'] });
    },
    onError: (e) => {
      setToDelete(null);
      setError(errorMessage(e));
    },
  });

  const onAction = (kind: Action, trip: DriverTripItem) => (kind === 'delete' ? setToDelete(trip) : act.mutate({ kind, id: trip.id }));

  return (
    <Screen>
      <H1>Mes trajets</H1>
      <Chips
        label="Type de trajets"
        options={[
          { value: 'upcoming' as TripsTab, label: 'À venir' },
          { value: 'past' as TripsTab, label: 'Passés' },
          { value: 'drafts' as TripsTab, label: 'Brouillons' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <ButtonLink href="/app/conduire/trajets/nouveau" title="Proposer un trajet" />
      {error ? <Banner>{error}</Banner> : null}

      {tab === 'past' && payouts.data ? (
        <Card as="section">
          <H2>Mes revenus</H2>
          <KeyValue label="Déjà reversé" value={formatXof(payouts.data.paidXof)} strong />
          <KeyValue label="À venir" value={formatXof(payouts.data.upcomingXof)} />
          {payouts.data.frozenXof > 0 ? <KeyValue label="Gelé (litige)" value={formatXof(payouts.data.frozenXof)} /> : null}
          <ButtonLink href="/app/reversements" title="Voir les reversements" variant="secondary" />
        </Card>
      ) : null}

      <QueryView query={query}>
        {(page) => {
          const items = visibleTrips(page.items ?? [], tab);
          return items.length === 0 ? (
            <Empty title={tab === 'drafts' ? 'Aucun brouillon' : tab === 'past' ? 'Aucun trajet passé' : 'Aucun trajet à venir'} text="Les trajets que tu proposes apparaissent ici." />
          ) : (
            <section className="ui-screen" aria-label="Mes trajets">
              {items.map((x) => (
                <TripRow key={x.id} t={x} tab={tab} onAction={onAction} busy={act.isPending && act.variables?.id === x.id} />
              ))}
            </section>
          );
        }}
      </QueryView>

      <Confirm
        open={toDelete !== null}
        title="Supprimer ce trajet ?"
        confirmLabel="Supprimer"
        cancelLabel="Garder"
        danger
        busy={act.isPending}
        onConfirm={() => toDelete && act.mutate({ kind: 'delete', id: toDelete.id })}
        onCancel={() => setToDelete(null)}
      >
        Un trajet sans réservation est effacé ; avec des réservations terminées, il est archivé.
      </Confirm>
    </Screen>
  );
}
