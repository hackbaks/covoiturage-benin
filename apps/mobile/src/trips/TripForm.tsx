import { useState } from 'react';
import type { TripPreferences, Vehicle } from '../api/types';
import { CheckRow } from '../ui/CheckRow';
import { DateTimeField } from '../ui/DateTimeField';
import { Banner, Body, Button, Chips, H2, TextField } from '../ui/kit';
import { PlaceField, PlaceValue } from '../ui/PlaceField';
import { nextSlot, WEEKDAYS } from '../lib/datetime';
import { Toggle } from '../ui/extras';
import { FarePreview } from './FarePreview';
import { PreferencesEditor } from './PreferencesEditor';
import type { TripFormState } from './payload';

const MAX_WAYPOINTS = 5;

export interface TripFormInitial {
  departureAt?: Date;
  seats?: number;
  detour?: number;
  fare?: string;
  notes?: string;
  preferences?: TripPreferences;
}

interface Props {
  mode: 'create' | 'edit';
  vehicles: Pick<Vehicle, 'id' | 'brand' | 'model' | 'seats'>[];
  initial?: TripFormInitial;
  error: string | null;
  busy: boolean;
  /** Création : brouillon ou publication. Modification : enregistrement (draft = false). */
  onSubmit: (state: TripFormState, draft: boolean) => void;
}

/** Formulaire de trajet (création ou modification) : prix libre, aperçu de la commission, préférences, étapes. */
export function TripForm({ mode, vehicles, initial, error, busy, onSubmit }: Props) {
  const [origin, setOrigin] = useState<PlaceValue | null>(null);
  const [destination, setDestination] = useState<PlaceValue | null>(null);
  const [departureAt, setDepartureAt] = useState(() => initial?.departureAt ?? nextSlot(new Date(), 60));
  const [vehicleId, setVehicleId] = useState<string | null>(null);
  const [seats, setSeats] = useState(initial?.seats ?? 2);
  const [detour, setDetour] = useState(initial?.detour ?? 10);
  const [fare, setFare] = useState(initial?.fare ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [preferences, setPreferences] = useState<TripPreferences>(initial?.preferences ?? {});
  const [waypoints, setWaypoints] = useState<(PlaceValue | null)[]>([]);
  const [declared, setDeclared] = useState(mode === 'edit');
  const [regular, setRegular] = useState(false);
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  const vehicle = vehicles.find((v) => v.id === (vehicleId ?? vehicles[0]?.id));
  const seatChoices = Math.min(6, vehicle?.seats ?? 6);

  const state = (): TripFormState => ({
    origin, destination, departureAt, vehicle: vehicle ? { id: vehicle.id, seats: vehicle.seats } : undefined, seats, detour, fare, notes, preferences,
    waypoints: waypoints.filter((w): w is PlaceValue => w !== null), declared, regular, weekdays,
  });

  return (
    <>
      {mode === 'create' && (
        <>
          <PlaceField label="Départ" value={origin} onChange={setOrigin} hint="Choisis plutôt un lieu public qu’une adresse de domicile." />
          <PlaceField label="Destination" value={destination} onChange={setDestination} allowCurrentLocation={false} />
          <H2>Étapes (facultatif)</H2>
          {waypoints.map((w, i) => (
            <PlaceField key={i} label={`Étape ${i + 1}`} value={w} onChange={(v) => setWaypoints((cur) => cur.map((x, j) => (j === i ? v : x)))} allowCurrentLocation={false} />
          ))}
          {waypoints.length < MAX_WAYPOINTS && <Button title="Ajouter une étape" variant="secondary" onPress={() => setWaypoints((cur) => [...cur, null])} />}
          {waypoints.length > 0 && <Button title="Retirer la dernière étape" variant="quiet" onPress={() => setWaypoints((cur) => cur.slice(0, -1))} />}
        </>
      )}

      {mode === 'create' && <Toggle label="Trajet régulier (chaque semaine)" value={regular} onChange={setRegular} />}
      <DateTimeField label={regular ? 'Heure de départ' : 'Départ'} value={departureAt} onChange={setDepartureAt} minimum={new Date()} />

      {regular && (
        <>
          <Body>Jours</Body>
          <Chips multiple options={WEEKDAYS.map((w) => ({ value: w.iso as number, label: w.short }))} value={weekdays} onChange={(v) => setWeekdays((cur) => (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]))} label="Jours de la semaine" />
          <Body small muted>Un trajet régulier est publié directement ; l’heure du jour choisi est utilisée.</Body>
        </>
      )}

      {mode === 'create' && vehicles.length > 1 && (
        <>
          <Body>Véhicule</Body>
          <Chips options={vehicles.map((v) => ({ value: v.id, label: `${v.brand} ${v.model}` }))} value={vehicleId ?? vehicles[0].id} onChange={setVehicleId} label="Véhicule" />
        </>
      )}

      <H2>Places proposées</H2>
      <Chips options={Array.from({ length: seatChoices }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} value={seats} onChange={setSeats} label="Places proposées" />

      <H2>Détour accepté</H2>
      <Chips options={[5, 10, 15, 20].map((n) => ({ value: n, label: `${n} min` }))} value={detour} onChange={setDetour} label="Détour accepté" />

      <TextField
        label="Prix par passager (FCFA)"
        value={fare}
        onChangeText={setFare}
        keyboardType="number-pad"
        placeholder="0 pour un trajet gratuit"
        hint="Tu fixes le prix librement, sans minimum ni maximum. 0 = trajet gratuit."
      />
      <FarePreview fare={fare} />

      <TextField label="Précisions (facultatif)" value={notes} onChangeText={setNotes} multiline maxLength={300} placeholder="Point de rendez-vous, bagages…" />

      <H2>Préférences (facultatif)</H2>
      <PreferencesEditor value={preferences} onChange={setPreferences} />

      {mode === 'create' && (
        <CheckRow checked={declared} onChange={setDeclared} label="Je fais déjà ce trajet, que des passagers viennent ou non">
          Je fais déjà ce trajet, que des passagers viennent ou non.
        </CheckRow>
      )}

      {error && <Banner>{error}</Banner>}
      {mode === 'create' ? (
        <>
          <Button title="Publier le trajet" onPress={() => onSubmit(state(), false)} loading={busy} />
          {!regular && <Button title="Enregistrer en brouillon" variant="secondary" onPress={() => onSubmit(state(), true)} disabled={busy} />}
        </>
      ) : (
        <Button title="Enregistrer les modifications" onPress={() => onSubmit(state(), false)} loading={busy} />
      )}
    </>
  );
}
