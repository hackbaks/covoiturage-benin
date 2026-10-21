import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { apiErrorMessage, createAlert, saveSearch, searchTripsByBookingMode, searchTripsV2 } from '../src/api';
import { parseMode } from '../src/search/mode';
import { EMPTY_FILTERS, FilterDraft, savedFilters, searchHintKey, toFilterParams } from '../src/lib/search';
import { Banner, Body, Button, Empty, PageTitle, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';
import { SearchFilters } from '../src/ui/SearchFilters';
import { TripCard } from '../src/ui/TripCard';

export default function Results() {
  const p = useLocalSearchParams<{ oLabel: string; oLat: string; oLng: string; dLabel: string; dLat: string; dLng: string; at: string; seats: string; mode?: string }>();
  const qc = useQueryClient();
  const [windowMin, setWindowMin] = useState(60);
  const [filters, setFilters] = useState<FilterDraft>(() => ({ ...EMPTY_FILTERS, bookingMode: parseMode(p.mode) }));
  const [why, setWhy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);

  const base = useMemo(
    () => ({ origin: { lat: Number(p.oLat), lng: Number(p.oLng) }, destination: { lat: Number(p.dLat), lng: Number(p.dLng) }, departAt: new Date(p.at), seats: Number(p.seats) || 1 }),
    [p.oLat, p.oLng, p.dLat, p.dLng, p.at, p.seats],
  );
  const filterParams = useMemo(() => toFilterParams(filters, base.departAt), [filters, base.departAt]);
  const query = useQuery({
    queryKey: ['search', base, windowMin, filterParams],
    queryFn: async () => {
      // Sans filtre de mode, la recherche existante est appelée telle quelle.
      const res = filterParams.bookingMode ? await searchTripsByBookingMode({ ...base, windowMin, ...filterParams }) : await searchTripsV2({ ...base, windowMin, ...filterParams });
      for (const r of res.results) qc.setQueryData(searchHintKey(r.tripId), r);
      return res;
    },
  });

  async function alertMe() {
    setNotice(null);
    try {
      await createAlert(base);
      setNotice({ tone: 'good', text: 'C’est noté : nous te préviendrons par notification.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: apiErrorMessage(e) });
    }
  }

  async function saveCurrent() {
    setNotice(null);
    try {
      await saveSearch({ ...base, originLabel: p.oLabel, destinationLabel: p.dLabel, filters: savedFilters(filterParams), alerts: true });
      void qc.invalidateQueries({ queryKey: ['saved-searches'] });
      setNotice({ tone: 'good', text: 'Recherche sauvegardée. Tu seras prévenu(e) quand un nouveau trajet correspond.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: apiErrorMessage(e) });
    }
  }

  return (
    <Screen>
      <PageTitle eyebrow="Recherche">Trajets proposés</PageTitle>
      <Body muted>{p.oLabel} → {p.dLabel}</Body>
      <SearchFilters value={filters} onApply={setFilters} />
      <Button title="Sauvegarder cette recherche" variant="secondary" onPress={saveCurrent} />
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      <QueryView query={query}>
        {(data) =>
          data.results.length === 0 ? (
            <Empty
              title="Aucun trajet pour le moment"
              text="Élargis l’horaire, retire un filtre, ou laisse-nous te prévenir dès qu’un trajet compatible est publié."
              action={
                <View style={{ gap: 12, alignSelf: 'stretch' }}>
                  {windowMin < 240 && <Button title="Élargir l’horaire (± 4 h)" variant="secondary" onPress={() => setWindowMin(240)} />}
                  <Button title="Prévenez-moi si un trajet apparaît" onPress={alertMe} />
                </View>
              }
            />
          ) : (
            <View style={{ gap: 12 }}>
              {data.results.map((r) => (
                <TripCard
                  key={r.tripId}
                  r={r}
                  onOpen={() => router.push({ pathname: '/trip/[id]', params: { id: r.tripId, seats: String(base.seats) } })}
                  onWhy={() => setWhy(why === r.tripId ? null : r.tripId)}
                  showWhy={why === r.tripId}
                />
              ))}
              {windowMin < 240 && <Button title="Élargir l’horaire (± 4 h)" variant="secondary" onPress={() => setWindowMin(240)} />}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
