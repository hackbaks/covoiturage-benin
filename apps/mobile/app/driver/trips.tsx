import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import { apiErrorMessage, archiveTrip, deleteTrip, listMyTrips, myPayouts, publishTrip, tripsHistory } from '../../src/api';
import type { DriverTripItem } from '../../src/api/types';
import { formatDateTime } from '../../src/lib/datetime';
import { formatXof, TRIP_LABELS, tripTone } from '../../src/lib/format';
import { Badge, Body, Button, Card, Chips, Empty, H2, PageTitle, Row } from '../../src/ui/kit';
import { KeyValue } from '../../src/ui/extras';
import { QueryView } from '../../src/ui/QueryView';
import { useTheme } from '../../src/ui/theme';

type Tab = 'upcoming' | 'past' | 'drafts';

/** Revenu brut estimé d'un trajet terminé (avant commission) : les montants exacts sont dans « Reversements ». */
export function grossEstimate(t: Pick<DriverTripItem, 'seatsBooked' | 'fareXof' | 'status'>): number | null {
  return t.status === 'COMPLETED' && t.fareXof !== null && t.seatsBooked ? t.seatsBooked * t.fareXof : null;
}

function TripRow({ t, tab, onAction, busy }: { t: DriverTripItem; tab: Tab; onAction: (kind: 'publish' | 'archive' | 'delete', t: DriverTripItem) => void; busy: boolean }) {
  const gross = grossEstimate(t);
  return (
    <Card accessibilityLabel={`Trajet ${t.originLabel} vers ${t.destinationLabel}`}>
      <Row wrap>
        <Badge text={TRIP_LABELS[t.status]} tone={tripTone(t.status)} />
        {t.full && <Badge text="Complet" tone="warn" />}
      </Row>
      <Body>{t.originLabel} → {t.destinationLabel}</Body>
      <Body muted>{formatDateTime(t.departureAt)} · {t.fareXof === null ? 'prix à définir' : t.fareXof === 0 ? 'gratuit' : `${formatXof(t.fareXof)} par passager`}</Body>
      <Body muted small>{t.seatsTotal - t.seatsAvailable}/{t.seatsTotal} place(s) réservée(s){t.passengerCount !== undefined ? ` · ${t.passengerCount} passager(s)` : ''}</Body>
      {gross !== null && <Body small>Revenu brut estimé : {formatXof(gross)} (avant commission)</Body>}
      {tab === 'drafts' && (
        <>
          <Button title="Publier" onPress={() => onAction('publish', t)} loading={busy} />
          <Button title="Modifier" variant="secondary" onPress={() => router.push({ pathname: '/driver/trip-edit/[id]', params: { id: t.id } })} />
        </>
      )}
      {tab === 'upcoming' && (
        <>
          <Button title="Ouvrir" variant="secondary" onPress={() => router.push({ pathname: '/driver/trip/[id]', params: { id: t.id } })} />
          {t.status === 'SCHEDULED' && <Button title="Modifier" variant="secondary" onPress={() => router.push({ pathname: '/driver/trip-edit/[id]', params: { id: t.id } })} />}
        </>
      )}
      {tab === 'past' && t.status !== 'ARCHIVED' && <Button title="Archiver" variant="secondary" onPress={() => onAction('archive', t)} loading={busy} />}
      {(t.status === 'DRAFT' || t.status === 'SCHEDULED') && <Button title="Supprimer" variant="danger" onPress={() => onAction('delete', t)} disabled={busy} />}
    </Card>
  );
}

/** « Mes trajets » du conducteur : à venir, passés (avec revenus), brouillons. */
export default function DriverTrips() {
  const t = useTheme();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('upcoming');
  const upcoming = useQuery({ queryKey: ['driver-trips', 'upcoming'], queryFn: () => listMyTrips({ scope: 'upcoming' }), enabled: tab === 'upcoming' });
  const drafts = useQuery({ queryKey: ['driver-trips', 'drafts'], queryFn: () => listMyTrips({ status: 'DRAFT' }), enabled: tab === 'drafts' });
  const past = useQuery({ queryKey: ['driver-trips', 'past'], queryFn: () => tripsHistory({ scope: 'past' }), enabled: tab === 'past' });
  const payouts = useQuery({ queryKey: ['payouts-summary'], queryFn: () => myPayouts(1), enabled: tab === 'past' });
  const query = tab === 'upcoming' ? upcoming : tab === 'drafts' ? drafts : past;

  const act = useMutation<unknown, unknown, { kind: 'publish' | 'archive' | 'delete'; id: string }>({
    mutationFn: ({ kind, id }) => (kind === 'publish' ? publishTrip(id) : kind === 'archive' ? archiveTrip(id) : deleteTrip(id)),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['driver-trips'] }),
    onError: (e) => Alert.alert('Action impossible', apiErrorMessage(e)),
  });

  function onAction(kind: 'publish' | 'archive' | 'delete', trip: DriverTripItem) {
    if (kind !== 'delete') return act.mutate({ kind, id: trip.id });
    Alert.alert('Supprimer ce trajet ?', 'Un trajet sans réservation est effacé ; avec des réservations terminées, il est archivé.', [
      { text: 'Garder', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: () => act.mutate({ kind, id: trip.id }) },
    ]);
  }

  const items = (query.data?.items ?? []).filter((x) => (tab === 'upcoming' ? x.status !== 'DRAFT' : true));

  return (
    <ScrollView style={{ backgroundColor: t.bg }} contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}>
      <PageTitle eyebrow="Trajet">Mes trajets</PageTitle>
      <Chips
        label="Type de trajets"
        options={[{ value: 'upcoming' as Tab, label: 'À venir' }, { value: 'past' as Tab, label: 'Passés' }, { value: 'drafts' as Tab, label: 'Brouillons' }]}
        value={tab}
        onChange={setTab}
      />
      <Button title="Proposer un trajet" onPress={() => router.push('/driver/trip-new')} />

      {tab === 'past' && payouts.data && (
        <Card accessibilityLabel="Mes revenus">
          <H2>Mes revenus</H2>
          <KeyValue numeric label="Déjà reversé" value={formatXof(payouts.data.paidXof)} strong />
          <KeyValue numeric label="À venir" value={formatXof(payouts.data.upcomingXof)} />
          {payouts.data.frozenXof > 0 && <KeyValue numeric label="Gelé (litige)" value={formatXof(payouts.data.frozenXof)} />}
          <Button title="Voir les reversements" variant="secondary" onPress={() => router.push('/payouts')} />
        </Card>
      )}

      <QueryView query={query}>
        {() =>
          items.length === 0 ? (
            <Empty title={tab === 'drafts' ? 'Aucun brouillon' : tab === 'past' ? 'Aucun trajet passé' : 'Aucun trajet à venir'} text="Les trajets que tu proposes apparaissent ici." />
          ) : (
            <View style={{ gap: 12 }}>
              {items.map((x) => <TripRow key={x.id} t={x} tab={tab} onAction={onAction} busy={act.isPending && act.variables?.id === x.id} />)}
            </View>
          )
        }
      </QueryView>
    </ScrollView>
  );
}
