import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, createVehicle, httpStatus } from '../../src/api';
import { vehicleError } from '../../src/lib/input';
import { Banner, Body, Button, Chips, Screen, TextField } from '../../src/ui/kit';

export default function VehicleNew() {
  const qc = useQueryClient();
  const [plate, setPlate] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [seats, setSeats] = useState(3);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const draft = { plate: plate.trim(), brand: brand.trim(), model: model.trim(), color: color.trim(), seats };
    const problem = vehicleError(draft);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const created = await createVehicle(draft);
      await qc.invalidateQueries({ queryKey: ['driver'] });
      await qc.invalidateQueries({ queryKey: ['vehicles'] });
      // Étape suivante : les photos (1 à 5) servent à la vérification et à la reconnaissance au départ.
      router.replace({ pathname: '/driver/vehicle/[id]', params: { id: created.id } });
    } catch (e) {
      setError(httpStatus(e) === 409 ? 'Cette plaque est déjà enregistrée.' : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TextField label="Plaque d’immatriculation" value={plate} onChangeText={setPlate} autoCapitalize="characters" maxLength={15} />
      <TextField label="Marque" value={brand} onChangeText={setBrand} maxLength={40} placeholder="Toyota" />
      <TextField label="Modèle" value={model} onChangeText={setModel} maxLength={40} placeholder="Corolla" />
      <TextField label="Couleur" value={color} onChangeText={setColor} maxLength={30} placeholder="Gris" />
      <Body>Places passagers (sans le conducteur)</Body>
      <Chips options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} value={seats} onChange={setSeats} label="Places passagers" />
      {error && <Banner>{error}</Banner>}
      <Button title="Enregistrer le véhicule" onPress={save} loading={busy} />
    </Screen>
  );
}
