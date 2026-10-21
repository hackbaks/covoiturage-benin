import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, RefreshControl, ScrollView, View } from 'react-native';
import { apiErrorMessage, getDriver, httpStatus, myRecurring, myTrips, stopRecurring } from '../../src/api';
import type { DriverProfile } from '../../src/api/types';
import { driverStatusSummary } from '../../src/driver/dossier';
import { formatDateTime, weekdaysLabel } from '../../src/lib/datetime';
import { isDriverBlocked, type DriverStatus } from '../../src/lib/driver-status';
import { TRIP_LABELS, tripTone, VERIFICATION_LABELS, verificationTone } from '../../src/lib/format';
import { SeatSegments, SectionTitle } from '../../src/ui/components';
import { Badge, Banner, Body, Button, Card, Empty, H2, PageTitle, Row } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useTheme } from '../../src/ui/theme';

/** `GET /drivers/me` renvoie aussi le statut calculé et la demande de complément (types complets : `DriverProfileV2`). */
type WithStatus = { status?: DriverStatus; complementsRequested?: boolean };

function DossierCard({ d }: { d: DriverProfile }) {
  const { status, complementsRequested } = d as DriverProfile & WithStatus;
  const blocked = isDriverBlocked(status);
  const summary = status ? driverStatusSummary(status, complementsRequested) : null;
  const badge = summary ? { text: summary.label, tone: summary.tone } : { text: VERIFICATION_LABELS[d.verificationStatus], tone: verificationTone(d.verificationStatus) };
  return (
    <>
      <Card onPress={() => router.push((blocked ? '/driver/suspendu' : '/driver/dossier') as never)} accessibilityLabel={blocked ? 'Voir pourquoi mon compte est bloqué' : 'Voir mon dossier conducteur'}>
        <Row wrap>
          <H2>Mon dossier</H2>
          <Badge text={badge.text} tone={badge.tone} />
        </Row>
        {!d.eligibility.eligible && d.eligibility.reasons.map((r) => <Body key={r} muted small>• {r}</Body>)}
        {d.rejectionReason && <Banner tone="warn">{d.rejectionReason}</Banner>}
      </Card>
      {blocked && <Banner>Ta publication est bloquée. Ouvre le détail pour voir ce qui est à régler.</Banner>}
    </>
  );
}

export default function Drive() {
  const t = useTheme();
  const qc = useQueryClient();
  const driver = useQuery({
    queryKey: ['driver'],
    queryFn: () => getDriver().catch((e) => (httpStatus(e) === 404 || httpStatus(e) === 403 ? null : Promise.reject(e))),
  });
  const trips = useQuery({ queryKey: ['my-trips'], queryFn: () => myTrips(), enabled: !!driver.data });
  const rules = useQuery({ queryKey: ['recurring'], queryFn: myRecurring, enabled: !!driver.data });
  const stop = useMutation({
    mutationFn: stopRecurring,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['recurring'] });
      void qc.invalidateQueries({ queryKey: ['my-trips'] });
      if (r.keptWithBookings) Alert.alert('Trajet régulier arrêté', `${r.keptWithBookings} départ(s) déjà réservé(s) restent actifs : annule-les toi-même si besoin.`);
    },
    onError: (e) => Alert.alert('Erreur', apiErrorMessage(e)),
  });

  const upcoming = (trips.data ?? []).filter((x) => x.status === 'SCHEDULED' || x.status === 'IN_PROGRESS').sort((a, b) => a.departureAt.localeCompare(b.departureAt));

  return (
    <ScrollView
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={driver.isRefetching} onRefresh={() => { void driver.refetch(); void trips.refetch(); void rules.refetch(); }} />}
    >
      <PageTitle eyebrow="Conducteur">Conduire</PageTitle>
      <QueryView query={driver}>
        {(d) =>
          !d ? (
            <Empty title="Partage tes trajets" text="Tu fais déjà un trajet régulier ? Propose tes places libres et partage les frais. Ton dossier est vérifié avant ta première publication." action={<Button title="Devenir conducteur" onPress={() => router.push('/driver/apply')} />} />
          ) : (
            <View style={{ gap: 12 }}>
              <DossierCard d={d} />

              <Button title="Proposer un trajet" onPress={() => router.push('/driver/trip-new')} disabled={!d.eligibility.eligible || isDriverBlocked((d as DriverProfile & WithStatus).status)} />
              <Button title="Mes trajets et revenus" variant="secondary" onPress={() => router.push('/driver/trips')} />
              <Button title="Mes véhicules" variant="secondary" onPress={() => router.push('/driver/vehicles')} />
              <Button title="Mes reversements" variant="secondary" onPress={() => router.push('/payouts')} />
              {!d.eligibility.eligible && <Body small muted>La publication est disponible dès que ton dossier est vérifié et complet.</Body>}

              <SectionTitle title="Mes prochains trajets" count={upcoming.length || undefined} />
              {upcoming.length === 0 ? (
                <Body muted>Aucun trajet à venir.</Body>
              ) : (
                upcoming.map((x) => (
                  <Card key={x.id} onPress={() => router.push({ pathname: '/driver/trip/[id]', params: { id: x.id } })} accessibilityLabel={`Trajet ${x.originLabel} vers ${x.destinationLabel}`}>
                    <Badge text={TRIP_LABELS[x.status]} tone={tripTone(x.status)} />
                    <Body>{x.originLabel} → {x.destinationLabel}</Body>
                    <Body muted>{formatDateTime(x.departureAt)} · {x.seatsTotal - x.seatsAvailable}/{x.seatsTotal} place(s) réservée(s)</Body>
                    <SeatSegments total={x.seatsTotal} booked={x.seatsTotal - x.seatsAvailable} label={`${x.seatsTotal - x.seatsAvailable} place(s) réservée(s) sur ${x.seatsTotal}`} />
                  </Card>
                ))
              )}

              {(rules.data ?? []).filter((r) => r.active).length > 0 && <SectionTitle title="Trajets réguliers" />}
              {(rules.data ?? []).filter((r) => r.active).map((r) => (
                <Card key={r.id}>
                  <Body>{r.originLabel} → {r.destinationLabel}</Body>
                  <Body muted>{weekdaysLabel(r.weekdays)} · {r.departureTime}</Body>
                  <Button title="Arrêter ce trajet régulier" variant="secondary" onPress={() => Alert.alert('Arrêter ce trajet régulier ?', 'Les prochains départs sans réservation sont annulés.', [{ text: 'Garder', style: 'cancel' }, { text: 'Arrêter', style: 'destructive', onPress: () => stop.mutate(r.id) }])} loading={stop.isPending && stop.variables === r.id} />
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
    </ScrollView>
  );
}
