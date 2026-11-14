'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { SearchFilters } from '@/components/search/SearchFilters';
import { TripCard } from '@/components/trips/TripCard';
import { Button, ButtonLink } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, Empty, Screen } from '@/components/ui/kit';
import { createAlert } from '@/lib/endpoints';
import { saveSearch, searchTripsV2 } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { parseResultsQuery } from '@/lib/results-params';
import { EMPTY_FILTERS, savedFilters, searchHintKey, toFilterParams, type FilterDraft } from '@/lib/search';

const WIDE_WINDOW_MIN = 240;

/** Résultats d'une recherche (jumeau de app/results.tsx du mobile) : tri, filtres, « Élargir l'horaire », alerte, sauvegarde. */
export function ResultsView({ query }: { query: Record<string, string | undefined> }) {
  const input = useMemo(() => parseResultsQuery(query), [query]);
  if (!input) {
    return (
      <Screen>
        <Banner>Cette recherche est incomplète ou n’est plus valide.</Banner>
        <ButtonLink href="/app/recherche" title="Nouvelle recherche" variant="secondary" />
      </Screen>
    );
  }
  return <Results input={input} />;
}

function Results({ input }: { input: NonNullable<ReturnType<typeof parseResultsQuery>> }) {
  const qc = useQueryClient();
  const [windowMin, setWindowMin] = useState(60);
  const [filters, setFilters] = useState<FilterDraft>(EMPTY_FILTERS);
  const [why, setWhy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);

  const base = useMemo(() => ({ origin: input.origin, destination: input.destination, departAt: input.departAt, seats: input.seats }), [input]);
  const filterParams = useMemo(() => toFilterParams(filters, base.departAt), [filters, base.departAt]);
  const search = useQuery({
    queryKey: ['search', input.origin, input.destination, input.departAt.toISOString(), input.seats, windowMin, filterParams],
    queryFn: async () => {
      const res = await searchTripsV2({ ...base, windowMin, ...filterParams });
      for (const r of res.results) qc.setQueryData(searchHintKey(r.tripId), r); // le détail réutilise le résultat (compatibilité, prix)
      return res;
    },
  });

  async function alertMe() {
    setNotice(null);
    try {
      await createAlert(base);
      setNotice({ tone: 'good', text: 'C’est noté : nous te préviendrons par notification.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: errorMessage(e) });
    }
  }

  async function saveCurrent() {
    setNotice(null);
    try {
      await saveSearch({ ...base, originLabel: input.oLabel, destinationLabel: input.dLabel, filters: savedFilters(filterParams), alerts: true });
      void qc.invalidateQueries({ queryKey: ['saved-searches'] });
      setNotice({ tone: 'good', text: 'Recherche sauvegardée. Tu seras prévenu(e) quand un nouveau trajet correspond.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: errorMessage(e) });
    }
  }

  const widen = windowMin < WIDE_WINDOW_MIN ? <Button title="Élargir l’horaire (± 4 h)" variant="secondary" onClick={() => setWindowMin(WIDE_WINDOW_MIN)} /> : null;

  return (
    <Screen>
      <Body muted>
        {input.oLabel} → {input.dLabel}
      </Body>
      <SearchFilters value={filters} onApply={setFilters} />
      <Button title="Sauvegarder cette recherche" variant="secondary" onClick={() => void saveCurrent()} />
      {notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}
      <QueryView query={search}>
        {(data) =>
          data.results.length === 0 ? (
            <Empty
              title="Aucun trajet pour le moment"
              text="Élargis l’horaire, retire un filtre, ou laisse-nous te prévenir dès qu’un trajet compatible est publié."
              action={
                <div className="ui-screen" style={{ alignSelf: 'stretch' }}>
                  {widen}
                  <Button title="Prévenez-moi si un trajet apparaît" onClick={() => void alertMe()} />
                </div>
              }
            />
          ) : (
            <section className="ui-screen" aria-label="Trajets proposés">
              {data.results.map((r) => (
                <TripCard key={r.tripId} r={r} href={`/app/trajet/${r.tripId}?places=${base.seats}`} onWhy={() => setWhy(why === r.tripId ? null : r.tripId)} showWhy={why === r.tripId} />
              ))}
              {widen}
            </section>
          )
        }
      </QueryView>
    </Screen>
  );
}
