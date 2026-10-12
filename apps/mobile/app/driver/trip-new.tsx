import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { apiErrorMessage, createRecurring, createTrip, getDriver } from '../../src/api';
import { nextSlot, toWallClock, WEEKDAYS } from '../../src/lib/datetime';
import { parseXof } from '../../src/lib/input';
import { Banner, Body, Button, Chips, H2, Screen, TextField } from '../../src/ui/kit';
import { DateTimeField } from '../../src/ui/DateTimeField';
import { PlaceField, PlaceValue } from '../../src/ui/PlaceField';
import { QueryView } from '../../src/ui/QueryView';
import { useTheme } from '../../src/ui/theme';
import { Text } from '../../src/ui/Text';

const pad = (n: number) => String(n).padStart(2, '0');

export default function TripNew() {
  const t = useTheme();
  const qc = useQueryClient();
  const driver = useQuery({ queryKey: ['driver'], queryFn: getDriver });
  const [origin, setOrigin] = useState<PlaceValue | null>(null);
  const [destination, setDestination] = useState<PlaceValue | null>(null);
  const [departureAt, setDepartureAt] = useState(() => nextSlot(new Date(), 60));
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [seats, setSeats] = useState(2);
  const [detour, setDetour] = useState(10);
  const [fare, setFare] = useState('');
  const [notes, setNotes] = useState('');
  const [regular, setRegular] = useState(false);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [declared, setDeclared] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(vehicles: { id: string; seats: number }[]) {
    const vehicle = vehicles.find((v) => v.id === (vehicleId ?? vehicles[0]?.id));
    if (!vehicle) return setError('Ajoute d’abord un véhicule.');
    if (!origin || !destination) return setError('Choisis le départ et la destination dans les suggestions.');
    if (!declared) return setError('Confirme que tu faisais déjà ce trajet.');
    if (regular && weekdays.length === 0) return setError('Choisis au moins un jour.');
    const fareXof = fare.trim() ? parseXof(fare) : undefined;
    if (fare.trim() && fareXof === null) return setError('Participation invalide.');

    setBusy(true);
    setError(null);
    try {
      const common = {
        originLabel: origin.label, destinationLabel: destination.label, origin: origin.location, destination: destination.location,
        seats: Math.min(seats, vehicle.seats), vehicleId: vehicle.id, maxDetourMin: detour, fareXof: fareXof ?? undefined, notes: notes.trim() || undefined,
      };
      if (regular) {
        const wall = toWallClock(departureAt).time;
        await createRecurring({ ...common, weekdays, departureTime: `${pad(wall.getHours())}:${pad(wall.getMinutes())}` });
      } else {
        const trip = await createTrip({ ...common, departureAt });
        void qc.invalidateQueries({ queryKey: ['my-trips'] });
        router.replace({ pathname: '/driver/trip/[id]', params: { id: trip.id } });
        return;
      }
      void qc.invalidateQueries({ queryKey: ['my-trips'] });
      void qc.invalidateQueries({ queryKey: ['recurring'] });
      router.back();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <QueryView query={driver}>
        {(d) =>
          d.vehicles.length === 0 ? (
            <>
              <Banner tone="warn">Ajoute d’abord un véhicule pour proposer un trajet.</Banner>
              <Button title="Ajouter un véhicule" onPress={() => router.push('/driver/vehicle-new')} />
            </>
          ) : (
            <>
              <PlaceField label="Départ" value={origin} onChange={setOrigin} hint="Choisis plutôt un lieu public qu’une adresse de domicile." />
              <PlaceField label="Destination" value={destination} onChange={setDestination} allowCurrentLocation={false} />

              <Pressable accessibilityRole="switch" accessibilityState={{ checked: regular }} onPress={() => setRegular(!regular)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
                <View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: regular ? t.primary : t.border, padding: 3, alignItems: regular ? 'flex-end' : 'flex-start' }}>
                  <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: t.surface }} />
                </View>
                <Body>Trajet régulier (chaque semaine)</Body>
              </Pressable>

              <DateTimeField label={regular ? 'Heure de départ' : 'Départ'} value={departureAt} onChange={setDepartureAt} minimum={new Date()} />
              {regular && (
                <>
                  <Body>Jours</Body>
                  <Chips multiple options={WEEKDAYS.map((w) => ({ value: w.iso as number, label: w.short }))} value={weekdays} onChange={(v) => setWeekdays((cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]))} label="Jours de la semaine" />
                  <Body small muted>Les départs des 7 prochains jours sont créés, puis chaque jour pour la semaine suivante. L’heure du jour choisi est utilisée.</Body>
                </>
              )}

              {d.vehicles.length > 1 && (
                <>
                  <Body>Véhicule</Body>
                  <Chips options={d.vehicles.map((v) => ({ value: v.id, label: `${v.brand} ${v.model}` }))} value={vehicleId ?? d.vehicles[0].id} onChange={setVehicleId} label="Véhicule" />
                </>
              )}

              <H2>Places proposées</H2>
              <Chips options={Array.from({ length: Math.min(6, (d.vehicles.find((v) => v.id === (vehicleId ?? d.vehicles[0].id)) ?? d.vehicles[0]).seats) }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} value={seats} onChange={setSeats} label="Places proposées" />

              <H2>Détour accepté</H2>
              <Chips options={[5, 10, 15, 20].map((n) => ({ value: n, label: `${n} min` }))} value={detour} onChange={setDetour} label="Détour accepté" />

              <TextField label="Participation par personne (FCFA, facultatif)" value={fare} onChangeText={setFare} keyboardType="number-pad" placeholder="Montant recommandé par défaut" hint="Un plafond s’applique : la participation partage les frais, elle ne rémunère pas un service." />
              <TextField label="Précisions (facultatif)" value={notes} onChangeText={setNotes} multiline maxLength={300} placeholder="Point de rendez-vous, bagages…" />

              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: declared }} onPress={() => setDeclared(!declared)} style={{ flexDirection: 'row', gap: 12, minHeight: 48, alignItems: 'flex-start' }}>
                <View style={{ width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: t.primary, backgroundColor: declared ? t.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {declared && <Text style={{ color: t.onPrimary, fontWeight: '800' }}>✓</Text>}
                </View>
                <Body style={{ flex: 1 }}>Je fais déjà ce trajet, que des passagers viennent ou non.</Body>
              </Pressable>

              {error && <Banner>{error}</Banner>}
              <Button title={regular ? 'Publier le trajet régulier' : 'Publier le trajet'} onPress={() => submit(d.vehicles)} loading={busy} />
            </>
          )
        }
      </QueryView>
    </Screen>
  );
}
