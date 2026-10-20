import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, createRecurring, createTripV2, getDriver, type FareCapRejection } from '../../src/api';
import { toWallClock } from '../../src/lib/datetime';
import { fareCapRejection } from '../../src/trips/policy';
import { buildNewTrip } from '../../src/trips/payload';
import { TripForm } from '../../src/trips/TripForm';
import { Banner, Button, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

/**
 * Publication d'un trajet. Le prix est libre : aucun plafond ni « montant recommandé » bloquant, seulement un aperçu de la
 * commission. Un brouillon n'est pas visible des passagers ; la publication revérifie le dossier, le véhicule et la date.
 */
export default function TripNew() {
  const qc = useQueryClient();
  const driver = useQuery({ queryKey: ['driver'], queryFn: getDriver });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fareError, setFareError] = useState<FareCapRejection | null>(null);

  async function submit(state: Parameters<typeof buildNewTrip>[0], draft: boolean) {
    const built = buildNewTrip(state, draft);
    if (!built.ok) return setError(built.error);
    setBusy(true);
    setError(null);
    setFareError(null);
    try {
      if (state.regular) {
        // Un trajet régulier n'accepte ni brouillon, ni préférences, ni étapes (contrat de l'API).
        const { departureAt, draft: _d, preferences: _p, waypoints: _w, ...rest } = built.value;
        const wall = toWallClock(departureAt).time;
        const pad = (n: number) => String(n).padStart(2, '0');
        await createRecurring({ ...rest, weekdays: state.weekdays ?? [], departureTime: `${pad(wall.getHours())}:${pad(wall.getMinutes())}` });
        void qc.invalidateQueries({ queryKey: ['recurring'] });
        void qc.invalidateQueries({ queryKey: ['my-trips'] });
        router.back();
        return;
      }
      const trip = await createTripV2(built.value);
      void qc.invalidateQueries({ queryKey: ['my-trips'] });
      void qc.invalidateQueries({ queryKey: ['driver-trips'] });
      router.replace(draft ? '/driver/trips' : { pathname: '/driver/trip/[id]', params: { id: trip.id } });
    } catch (e) {
      // Dépassement du plafond : message de l'API sous le champ prix ; toute autre erreur reste en bandeau.
      const cap = fareCapRejection(e);
      if (cap) setFareError(cap);
      else setError(apiErrorMessage(e));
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
            <TripForm mode="create" vehicles={d.vehicles} error={error} fareError={fareError} busy={busy} onSubmit={submit} />
          )
        }
      </QueryView>
    </Screen>
  );
}
