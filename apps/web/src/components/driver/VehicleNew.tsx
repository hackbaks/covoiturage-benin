'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { VehicleFields, type VehicleValues } from '@/components/driver/VehicleFields';
import { Button } from '@/components/ui/controls';
import { Banner, Screen } from '@/components/ui/kit';
import { createVehicle } from '@/lib/endpoints';
import { ApiError, errorMessage } from '@/lib/errors';
import { vehicleError } from '@/lib/input';

/** Création d'un véhicule (jumeau de app/driver/vehicle-new.tsx du mobile) ; l'étape suivante est l'ajout des photos. */
export function VehicleNew() {
  const router = useRouter();
  const qc = useQueryClient();
  const [values, setValues] = useState<VehicleValues>({ plate: '', brand: '', model: '', color: '', seats: 3 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const draft = { plate: values.plate.trim(), brand: values.brand.trim(), model: values.model.trim(), color: values.color.trim(), seats: values.seats };
    const problem = vehicleError(draft);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const created = await createVehicle(draft);
      await qc.invalidateQueries({ queryKey: ['driver'] });
      await qc.invalidateQueries({ queryKey: ['vehicles'] });
      // Étape suivante : les photos (1 à 5) servent à la vérification et à la reconnaissance au départ.
      router.replace(`/app/conduire/vehicule/${created.id}`);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? 'Cette plaque est déjà enregistrée.' : errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <Screen>
        <VehicleFields values={values} onChange={(patch) => setValues((cur) => ({ ...cur, ...patch }))} placeholders />
        {error ? <Banner>{error}</Banner> : null}
        <Button type="submit" title="Enregistrer le véhicule" loading={busy} />
      </Screen>
    </form>
  );
}
