'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TripForm } from '@/components/trips/TripForm';
import { Banner, Body, Screen } from '@/components/ui/kit';
import { QueryView } from '@/components/ui/QueryView';
import { getTrip } from '@/lib/endpoints';
import { listMyVehicles, updateTrip } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { buildTripUpdate, type TripFormState } from '@/lib/trip-payload';

/** Modification d'un brouillon ou d'un trajet publié (jumeau de app/driver/trip-edit/[id].tsx) : l'itinéraire ne change pas, le prix reste libre. */
export function TripEdit({ id }: { id: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listMyVehicles });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(state: TripFormState) {
    const built = buildTripUpdate(state, trip.data?.status === 'DRAFT');
    if (!built.ok) return setError(built.error);
    setBusy(true);
    setError(null);
    try {
      await updateTrip(id, built.value);
      await Promise.all([qc.invalidateQueries({ queryKey: ['trip', id] }), qc.invalidateQueries({ queryKey: ['driver-trips'] })]);
      router.back();
    } catch (e) {
      setError(errorMessage(e));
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
              <Body muted>
                {t.originLabel} → {t.destinationLabel}
              </Body>
              {t.seatsAvailable < t.seatsTotal ? <Banner tone="warn">Des places sont déjà réservées : le prix, l’horaire et le détour ne peuvent plus changer.</Banner> : null}
              <TripForm
                mode="edit"
                vehicles={vehicles.data ?? []}
                initial={{
                  departureAt: new Date(t.departureAt),
                  seats: t.seatsTotal,
                  detour: t.maxDetourMin,
                  fare: t.fareXof === null ? '' : String(t.fareXof),
                  notes: t.notes ?? '',
                  preferences: t.preferences ?? {},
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
