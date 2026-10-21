import { useState } from 'react';
import type { TripPreferences, Vehicle } from '../api/types';
import { BOOKING_MODE_HELP, BOOKING_MODE_LABEL, type BookingMode } from '../lib/booking-mode';
import { SegmentedControl } from '../ui/components';
import { CheckRow } from '../ui/CheckRow';
import { DateTimeField } from '../ui/DateTimeField';
import { SectionTitle } from '../ui/components';
import { Banner, Body, Button, Chips, PageTitle, TextField } from '../ui/kit';
import { PlaceField, PlaceValue } from '../ui/PlaceField';
import { nextSlot, WEEKDAYS } from '../lib/datetime';
import { Toggle } from '../ui/extras';
import { FarePreview } from './FarePreview';
import { PreferencesEditor } from './PreferencesEditor';
import { corridorLabel, corridorSelector, currencyLabel, defaultBookingMode, formatMoney, knownFareCap } from './policy';
import { useTripPolicy } from './useTripPolicy';
import type { TripFormState } from './payload';

const MAX_WAYPOINTS = 5;

export interface TripFormInitial {
  departureAt?: Date;
  seats?: number;
  detour?: number;
  fare?: string;
  notes?: string;
  preferences?: TripPreferences;
  /** Mode actuel du trajet (modification). */
  bookingMode?: BookingMode | null;
  /** Pays et corridor du trajet existant (modification) : le corridor se lit, il ne change pas. */
  countryId?: string | null;
  corridorId?: string | null;
  /** Places déjà réservées (modification). */
  reservedSeats?: number;
}

interface Props {
  mode: 'create' | 'edit';
  vehicles: Pick<Vehicle, 'id' | 'brand' | 'model' | 'seats'>[];
  initial?: TripFormInitial;
  error: string | null;
  busy: boolean;
  /** Erreur de dépassement du plafond (réponse FARE_ABOVE_CAP) : affichée sous le champ prix, avec le plafond renvoyé par l'API. */
  fareError?: { message: string; capXof: number | null } | null;
  /** Création : brouillon ou publication. Modification : enregistrement (draft = false). */
  onSubmit: (state: TripFormState, draft: boolean) => void;
}

/** Formulaire de trajet (création ou modification) : prix libre, aperçu de la commission, préférences, étapes. */
export function TripForm({ mode, vehicles, initial, error, busy, fareError, onSubmit }: Props) {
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
  const [pickedMode, setPickedMode] = useState<BookingMode | null>(null);
  const [corridorId, setCorridorId] = useState<string>(initial?.corridorId ?? '');
  const [localError, setLocalError] = useState<string | null>(null);
  const { me, country, policy, corridors } = useTripPolicy(initial?.countryId);
  // Mode choisi, sinon celui du trajet (modification), sinon le réglage « acceptation automatique » du profil.
  const bookingMode: BookingMode = pickedMode ?? initial?.bookingMode ?? defaultBookingMode(me?.autoAccept);
  const selector = corridorSelector(corridors, policy?.corridorsRequired);
  const corridor = corridors?.find((c) => c.id === corridorId);
  const cap = knownFareCap(policy, corridor, fareError?.capXof);
  const currency = currencyLabel(policy?.currencyCode ?? country?.currencyCode);

  const vehicle = vehicles.find((v) => v.id === (vehicleId ?? vehicles[0]?.id));
  const seatChoices = Math.min(6, vehicle?.seats ?? 6);

  const state = (): TripFormState => ({
    origin, destination, departureAt, vehicle: vehicle ? { id: vehicle.id, seats: vehicle.seats } : undefined, seats, detour, fare, notes, preferences, bookingMode, corridorId: corridorId || null,
    waypoints: waypoints.filter((w): w is PlaceValue => w !== null), declared, regular, weekdays,
  });

  function submit(draft: boolean) {
    if (mode === 'create' && selector.required && !corridorId) {
      setLocalError('Choisis le corridor de ton trajet.');
      return;
    }
    setLocalError(null);
    onSubmit(state(), draft);
  }

  return (
    <>
      <PageTitle eyebrow="Trajet">{mode === 'create' ? 'Proposer un trajet' : 'Modifier le trajet'}</PageTitle>
      {mode === 'create' && (
        <>
          <PlaceField label="Départ" value={origin} onChange={setOrigin} hint="Choisis plutôt un lieu public qu’une adresse de domicile." />
          <PlaceField label="Destination" value={destination} onChange={setDestination} allowCurrentLocation={false} />
          <SectionTitle title="Étapes (facultatif)" />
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

      {mode === 'create' && selector.visible && corridors && (
        <>
          <SectionTitle title={selector.required ? 'Corridor (obligatoire)' : 'Corridor'} />
          <Chips
            label="Corridor"
            options={[...(selector.required ? [] : [{ value: '', label: 'Détection automatique' }]), ...corridors.map((c) => ({ value: c.id, label: corridorLabel(c) }))]}
            value={corridorId}
            onChange={(v) => { setCorridorId(v); setLocalError(null); }}
          />
          <Body small muted>{selector.required ? 'Choisis le corridor sur lequel tu publies ce trajet.' : 'Sans choix, l’application retient le corridor le plus proche de ton départ et de ton arrivée.'}</Body>
        </>
      )}
      {mode === 'edit' && initial?.corridorId && corridors?.find((c) => c.id === initial.corridorId) && (
        <Body muted>Corridor : {corridorLabel(corridors.find((c) => c.id === initial.corridorId)!)}</Body>
      )}

      <SectionTitle title="Mode de réservation" />
      <SegmentedControl<BookingMode>
        label="Mode de réservation"
        options={(['AUTOMATIC', 'MANUAL'] as const).map((m) => ({ value: m, label: BOOKING_MODE_LABEL[m] }))}
        value={bookingMode}
        onChange={setPickedMode}
      />
      <Body small muted>{BOOKING_MODE_HELP[bookingMode]}</Body>
      {mode === 'edit' && <Body small muted>Le changement vaut pour les nouvelles demandes : les réservations déjà acceptées gardent leur mode.</Body>}

      <SectionTitle title="Places proposées" />
      <Chips options={Array.from({ length: seatChoices }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} value={seats} onChange={setSeats} label="Places proposées" />
      {mode === 'edit' && (initial?.reservedSeats ?? 0) > 0 && (
        <Body small muted>Déjà réservées : {initial?.reservedSeats} place{(initial?.reservedSeats ?? 0) > 1 ? 's' : ''}. Tu ne peux pas descendre en dessous.</Body>
      )}

      <SectionTitle title="Détour accepté" />
      <Chips options={[5, 10, 15, 20].map((n) => ({ value: n, label: `${n} min` }))} value={detour} onChange={setDetour} label="Détour accepté" />

      <TextField
        label={`Prix par passager (${currency})`}
        value={fare}
        onChangeText={setFare}
        keyboardType="number-pad"
        placeholder="0 pour un trajet gratuit"
        error={fareError?.message ?? null}
        hint={policy?.enabled ? 'Un maximum peut s’appliquer à ce trajet. 0 = trajet gratuit.' : 'Tu fixes le prix librement, sans minimum ni maximum. 0 = trajet gratuit.'}
      />
      {cap !== null && <Body small muted>Maximum autorisé : {formatMoney(cap, country?.currencyCode)}</Body>}
      <FarePreview fare={fare} />

      <TextField label="Précisions (facultatif)" value={notes} onChangeText={setNotes} multiline maxLength={300} placeholder="Point de rendez-vous, bagages…" />

      <SectionTitle title="Préférences (facultatif)" />
      <PreferencesEditor value={preferences} onChange={setPreferences} />

      {mode === 'create' && (
        <CheckRow checked={declared} onChange={setDeclared} label="Je fais déjà ce trajet, que des passagers viennent ou non">
          Je fais déjà ce trajet, que des passagers viennent ou non.
        </CheckRow>
      )}

      {(localError ?? error) && <Banner>{localError ?? error}</Banner>}
      {mode === 'create' ? (
        <>
          <Button title="Publier le trajet" onPress={() => submit(false)} loading={busy} />
          {!regular && <Button title="Enregistrer en brouillon" variant="secondary" onPress={() => submit(true)} disabled={busy} />}
        </>
      ) : (
        <Button title="Enregistrer les modifications" onPress={() => submit(false)} loading={busy} />
      )}
    </>
  );
}
