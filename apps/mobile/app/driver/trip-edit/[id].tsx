import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, getTrip, listMyVehicles, updateTrip } from '../../../src/api';
import { buildTripUpdate } from '../../../src/trips/payload';
import { TripForm } from '../../../src/trips/TripForm';
import { Banner, Body, Screen } from '../../../src/ui/kit';
import { QueryView } from '../../../src/ui/QueryView';
import { withUuidParams } from '../../../src/ui/InvalidLink';

/** Modification d'un brouillon ou d'un trajet publié (l'itinéraire ne change pas ; le prix reste libre). */
function TripEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listMyVehicles });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(state: Parameters<typeof buildTripUpdate>[0]) {
    const built = buildTripUpdate(state, trip.data?.status === 'DRAFT');
    if (!built.ok) return setError(built.error);
    setBusy(true);
    setError(null);
    try {
      await updateTrip(id, built.value);
      await Promise.all([qc.invalidateQueries({ queryKey: ['trip', id] }), qc.invalidateQueries({ queryKey: ['driver-trips'] }), qc.invalidateQueries({ queryKey: ['my-trips'] })]);
      router.back();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <QueryView query={trip}>
        {(t) =>
          t.status !== 'DRAFT' && t.status !== 'SCHEDULED' ? (
            <Banner tone="warn">Ce trajet ne peut plus être modifié.</Banner>
          ) : (
            <>
              <Body muted>{t.originLabel} → {t.destinationLabel}</Body>
              {t.seatsAvailable < t.seatsTotal && <Banner tone="warn">Des places sont déjà réservées : le prix, l’horaire et le détour ne peuvent plus changer.</Banner>}
              <TripForm
                mode="edit"
                vehicles={vehicles.data ?? []}
                initial={{
                  departureAt: new Date(t.departureAt), seats: t.seatsTotal, detour: t.maxDetourMin, fare: t.fareXof === null ? '' : String(t.fareXof),
                  notes: t.notes ?? '', preferences: t.preferences ?? {},
                }}
                error={error}
                busy={busy}
                onSubmit={submit}
              />
            </>
          )
        }
      </QueryView>
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(TripEdit, ['id'], []);
