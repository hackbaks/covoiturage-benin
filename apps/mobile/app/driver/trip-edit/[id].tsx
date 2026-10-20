import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, getTrip, listMyVehicles, updateTrip, type FareCapRejection, type TripV3 } from '../../../src/api';
import { TRIP_LABELS, tripTone } from '../../../src/lib/format';
import { fareCapRejection } from '../../../src/trips/policy';
import { buildTripUpdate } from '../../../src/trips/payload';
import { TripForm } from '../../../src/trips/TripForm';
import { Badge, Banner, Body, Screen } from '../../../src/ui/kit';
import { QueryView } from '../../../src/ui/QueryView';

/** Modification d'un brouillon ou d'un trajet publié (l'itinéraire ne change pas ; le prix reste libre). */
export default function TripEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: listMyVehicles });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fareError, setFareError] = useState<FareCapRejection | null>(null);

  async function submit(state: Parameters<typeof buildTripUpdate>[0]) {
    const built = buildTripUpdate(state, trip.data?.status === 'DRAFT', new Date(), trip.data && {
      bookingMode: (trip.data as TripV3).bookingMode, departureAt: new Date(trip.data.departureAt), fareXof: trip.data.fareXof, maxDetourMin: trip.data.maxDetourMin,
    });
    if (!built.ok) return setError(built.error);
    setBusy(true);
    setError(null);
    setFareError(null);
    try {
      await updateTrip(id, built.value);
      await Promise.all([qc.invalidateQueries({ queryKey: ['trip', id] }), qc.invalidateQueries({ queryKey: ['driver-trips'] }), qc.invalidateQueries({ queryKey: ['my-trips'] })]);
      router.back();
    } catch (e) {
      const cap = fareCapRejection(e);
      if (cap) setFareError(cap);
      else setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <QueryView query={trip}>
        {(t0) => {
          const t = t0 as TripV3;
          return t.status !== 'DRAFT' && t.status !== 'SCHEDULED' ? (
            <Banner tone="warn">Ce trajet ne peut plus être modifié.</Banner>
          ) : (
            <>
              <Badge text={TRIP_LABELS[t.status]} tone={tripTone(t.status)} />
              <Body muted>{t.originLabel} → {t.destinationLabel}</Body>
              {t.seatsAvailable < t.seatsTotal && <Banner tone="warn">Des places sont déjà réservées : le prix, l’horaire et le détour ne peuvent plus changer.</Banner>}
              <TripForm
                mode="edit"
                vehicles={vehicles.data ?? []}
                initial={{
                  departureAt: new Date(t.departureAt), seats: t.seatsTotal, detour: t.maxDetourMin, fare: t.fareXof === null ? '' : String(t.fareXof),
                  notes: t.notes ?? '', preferences: t.preferences ?? {},
                  bookingMode: t.bookingMode, countryId: t.countryId, corridorId: t.corridorId, reservedSeats: t.seatsTotal - t.seatsAvailable,
                }}
                error={error}
                fareError={fareError}
                busy={busy}
                onSubmit={submit}
              />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
