import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { apiErrorMessage, deleteSavedSearch, listSavedSearches } from '../src/api';
import type { SavedSearch } from '../src/api/types';
import { nextSlot } from '../src/lib/datetime';
import { savedSearchTitle } from '../src/lib/search';
import { SectionTitle } from '../src/ui/components';
import { Body, Button, Card, Chips, PageTitle, Row, Screen } from '../src/ui/kit';
import { DateTimeField } from '../src/ui/DateTimeField';
import { PlaceField, PlaceValue } from '../src/ui/PlaceField';
import { filterToMode, MODE_FILTER_OPTIONS, modeToFilter, parseMode, type ModeFilter } from '../src/search/mode';
import { BOOKING_MODE_HELP } from '../src/lib/booking-mode';

export default function Search() {
  const qc = useQueryClient();
  const [origin, setOrigin] = useState<PlaceValue | null>(null);
  const [destination, setDestination] = useState<PlaceValue | null>(null);
  const [departAt, setDepartAt] = useState(() => nextSlot(new Date(), 60));
  const [seats, setSeats] = useState(1);
  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');
  const mode = filterToMode(modeFilter);
  const saved = useQuery({ queryKey: ['saved-searches'], queryFn: listSavedSearches });
  const remove = useMutation({
    mutationFn: (id: string) => deleteSavedSearch(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['saved-searches'] }),
    onError: (e) => Alert.alert('Suppression impossible', apiErrorMessage(e)),
  });

  const ready = !!origin && !!destination;

  function go() {
    if (!origin || !destination) return;
    router.push({
      pathname: '/results',
      params: {
        oLabel: origin.label, oLat: String(origin.location.lat), oLng: String(origin.location.lng),
        dLabel: destination.label, dLat: String(destination.location.lat), dLng: String(destination.location.lng),
        at: departAt.toISOString(), seats: String(seats), ...(mode ? { mode } : {}),
      },
    });
  }

  function replay(s: SavedSearch) {
    const c = s.criteria;
    // Une recherche sauvegardée sans date (ou périmée) est rejouée pour le prochain créneau.
    const at = c.departAt && new Date(c.departAt).getTime() > Date.now() ? c.departAt : nextSlot(new Date(), 60).toISOString();
    router.push({
      pathname: '/results',
      params: {
        oLabel: c.originLabel ?? 'Départ', oLat: String(c.origin.lat), oLng: String(c.origin.lng),
        dLabel: c.destinationLabel ?? 'Arrivée', dLat: String(c.destination.lat), dLng: String(c.destination.lng),
        at, seats: String(c.seats), ...(parseMode(c.filters?.bookingMode) ? { mode: parseMode(c.filters?.bookingMode)! } : {}),
      },
    });
  }

  return (
    <Screen>
      <PageTitle eyebrow="Recherche">Chercher un trajet</PageTitle>
      <PlaceField label="Départ" value={origin} onChange={setOrigin} />
      <PlaceField label="Destination" value={destination} onChange={setDestination} allowCurrentLocation={false} />
      <DateTimeField label="Départ souhaité" value={departAt} onChange={setDepartAt} minimum={new Date()} />
      <Body>Nombre de places</Body>
      <Chips options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} value={seats} onChange={setSeats} label="Nombre de places" />
      <Body>Mode de réservation</Body>
      <Chips options={MODE_FILTER_OPTIONS} value={modeToFilter(mode)} onChange={setModeFilter} label="Mode de réservation" />
      {mode && <Body small muted>{BOOKING_MODE_HELP[mode]}</Body>}
      <Button title="Chercher" onPress={go} disabled={!ready} />
      {!ready && <Body small muted>Choisis un lieu de départ et une destination dans les suggestions.</Body>}

      {(saved.data?.length ?? 0) > 0 && (
        <View style={{ gap: 12 }}>
          <SectionTitle title="Recherches sauvegardées" count={saved.data!.length} />
          {saved.data!.map((s) => (
            <Card key={s.id}>
              <Body>{savedSearchTitle(s)}</Body>
              <Body muted small>{s.criteria.seats} place{s.criteria.seats > 1 ? 's' : ''}{s.criteria.alerts ? ' · alertes activées' : ''}</Body>
              <Row>
                <View style={{ flex: 1 }}><Button title="Relancer" variant="secondary" onPress={() => replay(s)} /></View>
                <View style={{ flex: 1 }}><Button title="Supprimer" variant="quiet" onPress={() => remove.mutate(s.id)} loading={remove.isPending && remove.variables === s.id} /></View>
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
