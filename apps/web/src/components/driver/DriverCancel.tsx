'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/controls';
import { Banner, Body, Card, H1, H2, Screen } from '@/components/ui/kit';
import { QueryView } from '@/components/ui/QueryView';
import { formatDateTime } from '@/lib/datetime';
import { affectedPassengers } from '@/lib/driver-cancel';
import { cancelTrip, getTrip, tripBookings } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';

/** Annulation d'un trajet par le conducteur : avertissement clair avant la confirmation (jumeau de app/driver/cancel/[id].tsx). */
export function DriverCancel({ id }: { id: string }) {
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const bookings = useQuery({ queryKey: ['trip-bookings', id], queryFn: () => tripBookings(id) });
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: () => cancelTrip(id),
    onSuccess: async (r) => {
      setDone(r.notified);
      await Promise.all([qc.invalidateQueries({ queryKey: ['trip', id] }), qc.invalidateQueries({ queryKey: ['driver-trips'] })]);
    },
    onError: (e) => setError(errorMessage(e)),
  });

  if (done !== null) {
    return (
      <Screen>
        <H1>Trajet annulé</H1>
        <Banner tone="good">{done > 0 ? `${done} passager(s) prévenu(s) et remboursé(s) intégralement.` : 'Aucun passager n’était concerné.'}</Banner>
        <ButtonLink href="/app/conduire/trajets" title="Retour à mes trajets" />
      </Screen>
    );
  }

  return (
    <Screen>
      <QueryView query={trip}>
        {(t) => {
          const affected = affectedPassengers(bookings.data ?? []);
          return (
            <>
              <H1>Annuler ce trajet ?</H1>
              <Body>
                {t.originLabel} → {t.destinationLabel}
              </Body>
              <Body muted>{formatDateTime(t.departureAt)}</Body>
              <Banner>Attention : l’annulation d’un trajet confirmé pénalise fortement ta fiabilité et peut limiter tes prochaines publications.</Banner>
              <Card as="section">
                <H2>Conséquences</H2>
                <Body>• {affected.bookings > 0 ? `${affected.bookings} réservation(s) (${affected.seats} place(s)) seront annulées.` : 'Aucune réservation en cours.'}</Body>
                <Body>• Les passagers sont prévenus et remboursés intégralement, sans pénalité.</Body>
                <Body>• Une recherche de trajet de remplacement leur est proposée.</Body>
              </Card>
              {error ? <Banner>{error}</Banner> : null}
              <Button
                title="Confirmer l’annulation du trajet"
                variant="danger"
                onClick={() => {
                  setError(null);
                  cancel.mutate();
                }}
                loading={cancel.isPending}
              />
              <ButtonLink href={`/app/conduire/trajet/${id}`} title="Garder le trajet" variant="secondary" />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
