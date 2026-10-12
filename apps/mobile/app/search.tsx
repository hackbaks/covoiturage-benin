import { router } from 'expo-router';
import { useState } from 'react';
import { nextSlot } from '../src/lib/datetime';
import { Body, Button, Chips, Screen } from '../src/ui/kit';
import { DateTimeField } from '../src/ui/DateTimeField';
import { PlaceField, PlaceValue } from '../src/ui/PlaceField';

export default function Search() {
  const [origin, setOrigin] = useState<PlaceValue | null>(null);
  const [destination, setDestination] = useState<PlaceValue | null>(null);
  const [departAt, setDepartAt] = useState(() => nextSlot(new Date(), 60));
  const [seats, setSeats] = useState(1);

  const ready = !!origin && !!destination;

  function go() {
    if (!origin || !destination) return;
    router.push({
      pathname: '/results',
      params: {
        oLabel: origin.label, oLat: String(origin.location.lat), oLng: String(origin.location.lng),
        dLabel: destination.label, dLat: String(destination.location.lat), dLng: String(destination.location.lng),
        at: departAt.toISOString(), seats: String(seats),
      },
    });
  }

  return (
    <Screen>
      <PlaceField label="Départ" value={origin} onChange={setOrigin} />
      <PlaceField label="Destination" value={destination} onChange={setDestination} allowCurrentLocation={false} />
      <DateTimeField label="Départ souhaité" value={departAt} onChange={setDepartAt} minimum={new Date()} />
      <Body>Nombre de places</Body>
      <Chips options={[1, 2, 3, 4].map((n) => ({ value: n, label: String(n) }))} value={seats} onChange={setSeats} label="Nombre de places" />
      <Button title="Chercher" onPress={go} disabled={!ready} />
      {!ready && <Body small muted>Choisis un lieu de départ et une destination dans les suggestions.</Body>}
    </Screen>
  );
}
