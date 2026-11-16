'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Chips } from '@/components/ui/controls';
import { DateTimeField } from '@/components/ui/DateTimeField';
import { Banner, Body, Card, H2, Row, Screen } from '@/components/ui/kit';
import { PlaceField } from '@/components/ui/PlaceField';
import type { SavedSearch } from '@/lib/api-types';
import { nextSlot } from '@/lib/datetime';
import { deleteSavedSearch, listSavedSearches } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { MAX_SEATS, replayQuery, resultsQuery } from '@/lib/results-params';
import type { PlaceValue } from '@/lib/places';
import { savedSearchTitle } from '@/lib/search';

/** Formulaire de recherche (jumeau de app/search.tsx du mobile) : départ, destination, date, places, recherches sauvegardées. */
export function SearchForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const [origin, setOrigin] = useState<PlaceValue | null>(null);
  const [destination, setDestination] = useState<PlaceValue | null>(null);
  const [departAt, setDepartAt] = useState(() => nextSlot(new Date(), 60));
  const [seats, setSeats] = useState(1);
  const saved = useQuery({ queryKey: ['saved-searches'], queryFn: listSavedSearches });
  const remove = useMutation({
    mutationFn: (id: string) => deleteSavedSearch(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['saved-searches'] }),
  });

  const ready = !!origin && !!destination;

  function go() {
    if (!origin || !destination) return;
    router.push(`/app/resultats?${resultsQuery({ origin, destination, departAt, seats })}`);
  }

  const replay = (s: SavedSearch) => router.push(`/app/resultats?${replayQuery(s)}`);

  return (
    <Screen>
      <h1 className="sr-only">Rechercher un trajet</h1>
      <PlaceField label="Départ" value={origin} onChange={setOrigin} />
      <PlaceField label="Destination" value={destination} onChange={setDestination} allowCurrentLocation={false} />
      <DateTimeField label="Départ souhaité" value={departAt} onChange={setDepartAt} minimum={new Date()} />
      <Body>Nombre de places</Body>
      <Chips options={Array.from({ length: MAX_SEATS }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} value={seats} onChange={setSeats} label="Nombre de places" />
      <Button title="Chercher" onClick={go} disabled={!ready} />
      {!ready ? (
        <Body small muted>
          Choisis un lieu de départ et une destination dans les suggestions.
        </Body>
      ) : null}

      {remove.isError ? <Banner>{`Suppression impossible. ${errorMessage(remove.error)}`}</Banner> : null}
      {(saved.data?.length ?? 0) > 0 ? (
        <section className="ui-screen" aria-label="Recherches sauvegardées">
          <H2>Recherches sauvegardées</H2>
          {saved.data!.map((s) => (
            <Card key={s.id} as="article">
              <Body>{savedSearchTitle(s)}</Body>
              <Body muted small>
                {s.criteria.seats} place{s.criteria.seats > 1 ? 's' : ''}
                {s.criteria.alerts ? ' · alertes activées' : ''}
              </Body>
              <Row>
                <Button title="Relancer" variant="secondary" onClick={() => replay(s)} />
                <Button title="Supprimer" variant="quiet" onClick={() => remove.mutate(s.id)} loading={remove.isPending && remove.variables === s.id} />
              </Row>
            </Card>
          ))}
        </section>
      ) : null}
    </Screen>
  );
}
