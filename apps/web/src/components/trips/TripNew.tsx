'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { TripForm } from '@/components/trips/TripForm';
import { ButtonLink } from '@/components/ui/controls';
import { Banner, Screen } from '@/components/ui/kit';
import { QueryView } from '@/components/ui/QueryView';
import { createRecurring } from '@/lib/endpoints';
import { createTripV2 } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { useDriver } from '@/lib/queries';
import { buildNewTrip, type TripFormState } from '@/lib/trip-payload';
import { toRecurring } from '@/lib/trip-publish';

/**
 * Publication d'un trajet (jumeau de app/driver/trip-new.tsx). Le prix est libre : aucun plafond bloquant, seulement un aperçu
 * de la commission. Un brouillon n'est pas visible des passagers ; la publication revérifie le dossier, le véhicule et la date.
 */
export function TripNew() {
  const router = useRouter();
  const qc = useQueryClient();
  const driver = useDriver();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(state: TripFormState, draft: boolean) {
    const built = buildNewTrip(state, draft);
    if (!built.ok) return setError(built.error);
    setBusy(true);
    setError(null);
    try {
      if (state.regular) {
        await createRecurring(toRecurring(built.value, state.weekdays ?? []));
        void qc.invalidateQueries({ queryKey: ['recurring'] });
        void qc.invalidateQueries({ queryKey: ['driver-trips'] });
        router.replace('/app/conduire/trajets');
        return;
      }
      const trip = await createTripV2(built.value);
      void qc.invalidateQueries({ queryKey: ['driver-trips'] });
      router.replace(draft ? '/app/conduire/trajets' : `/app/conduire/trajet/${trip.id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <QueryView query={driver}>
        {(d) =>
          d === null ? (
            <>
              <Banner tone="warn">Dépose d’abord ta candidature de conducteur pour proposer un trajet.</Banner>
              <ButtonLink href="/app/conduire/candidature" title="Devenir conducteur" />
            </>
          ) : d.vehicles.length === 0 ? (
            <>
              <Banner tone="warn">Ajoute d’abord un véhicule pour proposer un trajet.</Banner>
              <ButtonLink href="/app/conduire/vehicules/nouveau" title="Ajouter un véhicule" />
            </>
          ) : (
            <TripForm mode="create" vehicles={d.vehicles} error={error} busy={busy} onSubmit={submit} />
          )
        }
      </QueryView>
    </Screen>
  );
}
