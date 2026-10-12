import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { apiErrorMessage, createAlert, searchTrips } from '../src/api';
import type { SearchResult } from '../src/api/types';
import { formatRelativeDay, formatTime } from '../src/lib/datetime';
import { compatibilityLabel, formatRating, formatXof } from '../src/lib/format';
import { Badge, Banner, Body, Button, Card, Empty, H2, Row, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';
import { useTheme } from '../src/ui/theme';

function Result({ r }: { r: SearchResult }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const label = compatibilityLabel(r.score);
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Trajet à ${formatTime(r.departureAt)} avec ${r.driver.firstName ?? 'un conducteur'}, ${r.score} pour cent compatible`}
        onPress={() => router.push({ pathname: '/trip/[id]', params: { id: r.tripId } })}
        style={{ gap: 6 }}
      >
        <Row wrap>
          <H2>{formatTime(r.departureAt)}</H2>
          <Body muted>{formatRelativeDay(r.departureAt)}</Body>
          <View style={{ flex: 1 }} />
          <Body style={{ fontWeight: '700' }}>{formatXof(r.fareXof)}</Body>
        </Row>
        <Body>{r.originLabel} → {r.destinationLabel}</Body>
        <Row wrap>
          <Body>{r.driver.firstName ?? 'Conducteur'}</Body>
          {r.driver.verified && <Badge text="Vérifié" tone="good" />}
          <Body muted small>{formatRating(r.driver.rating, r.driver.ratingCount)}</Body>
        </Row>
        <Row wrap>
          <Badge text={`${r.score} % · ${label.text}`} tone={label.tone === 'good' ? 'good' : label.tone === 'ok' ? 'warn' : 'neutral'} />
          <Body muted small>{r.seatsAvailable} place{r.seatsAvailable > 1 ? 's' : ''} · détour {r.detourMin} min</Body>
        </Row>
      </Pressable>

      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Body small style={{ color: t.primary, fontWeight: '600' }}>{open ? 'Masquer' : 'Pourquoi ce trajet ?'}</Body>
      </Pressable>
      {open && (
        <View style={{ gap: 6 }}>
          {r.factors.map((f) => (
            <Body key={f.code} small>• {f.label}</Body>
          ))}
          <Body small muted>Le pourcentage mesure la compatibilité avec ta recherche. Ce n’est pas une garantie que le trajet aura lieu.</Body>
        </View>
      )}
    </Card>
  );
}

export default function Results() {
  const p = useLocalSearchParams<{ oLabel: string; oLat: string; oLng: string; dLabel: string; dLat: string; dLng: string; at: string; seats: string }>();
  const [windowMin, setWindowMin] = useState(60);
  const [alertDone, setAlertDone] = useState(false);
  const [alertError, setAlertError] = useState<string | null>(null);

  const params = useMemo(
    () => ({
      origin: { lat: Number(p.oLat), lng: Number(p.oLng) },
      destination: { lat: Number(p.dLat), lng: Number(p.dLng) },
      departAt: new Date(p.at),
      seats: Number(p.seats) || 1,
    }),
    [p.oLat, p.oLng, p.dLat, p.dLng, p.at, p.seats],
  );
  const query = useQuery({ queryKey: ['search', params, windowMin], queryFn: () => searchTrips({ ...params, windowMin }) });

  async function alertMe() {
    setAlertError(null);
    try {
      await createAlert(params);
      setAlertDone(true);
    } catch (e) {
      setAlertError(apiErrorMessage(e));
    }
  }

  return (
    <Screen>
      <Body muted>{p.oLabel} → {p.dLabel}</Body>
      <QueryView query={query}>
        {(data) =>
          data.results.length === 0 ? (
            <Empty
              title="Aucun trajet pour le moment"
              text="Élargis l’horaire, ou laisse-nous te prévenir dès qu’un trajet compatible est publié."
              action={
                <View style={{ gap: 12, alignSelf: 'stretch' }}>
                  {windowMin < 240 && <Button title="Élargir l’horaire (± 4 h)" variant="secondary" onPress={() => setWindowMin(240)} />}
                  {alertDone ? <Banner tone="good">C’est noté : nous te préviendrons par notification.</Banner> : <Button title="Prévenez-moi si un trajet apparaît" onPress={alertMe} />}
                  {alertError && <Banner>{alertError}</Banner>}
                </View>
              }
            />
          ) : (
            <View style={{ gap: 12 }}>
              {data.results.map((r) => <Result key={r.tripId} r={r} />)}
              {windowMin < 240 && <Button title="Élargir l’horaire (± 4 h)" variant="secondary" onPress={() => setWindowMin(240)} />}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
