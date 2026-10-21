import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, cancelTrip, getTrip, tripBookings } from '../../../src/api';
import type { TripBooking } from '../../../src/api/types';
import { formatDateTime } from '../../../src/lib/datetime';
import { Banner, Body, Button, Card, H2, PageTitle, Screen } from '../../../src/ui/kit';
import { QueryView } from '../../../src/ui/QueryView';

/** Passagers concernés par l'annulation (demandes en attente et réservations acceptées). */
export function affectedPassengers(list: Pick<TripBooking, 'status' | 'seats'>[]): { bookings: number; seats: number } {
  const active = list.filter((b) => b.status === 'PENDING' || b.status === 'ACCEPTED');
  return { bookings: active.length, seats: active.reduce((n, b) => n + b.seats, 0) };
}

/** Annulation d'un trajet par le conducteur : avertissement clair avant la confirmation. */
export default function DriverCancel() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const bookings = useQuery({ queryKey: ['trip-bookings', id], queryFn: () => tripBookings(id) });
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: () => cancelTrip(id),
    onSuccess: async (r) => {
      setDone(r.notified);
      await Promise.all([qc.invalidateQueries({ queryKey: ['trip', id] }), qc.invalidateQueries({ queryKey: ['driver-trips'] }), qc.invalidateQueries({ queryKey: ['my-trips'] })]);
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  if (done !== null) {
    return (
      <Screen>
        <PageTitle eyebrow="Trajet">Trajet annulé</PageTitle>
        <Banner tone="good">{done > 0 ? `${done} passager(s) prévenu(s) et remboursé(s) intégralement.` : 'Aucun passager n’était concerné.'}</Banner>
        <Button title="Retour à mes trajets" onPress={() => router.replace('/driver/trips')} />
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
              <PageTitle eyebrow="Trajet">Annuler ce trajet ?</PageTitle>
              <Body>{t.originLabel} → {t.destinationLabel}</Body>
              <Body muted>{formatDateTime(t.departureAt)}</Body>
              <Banner>Attention : l’annulation d’un trajet confirmé pénalise fortement ta fiabilité et peut limiter tes prochaines publications.</Banner>
              <Card accessibilityLabel="Conséquences de l’annulation">
                <H2>Conséquences</H2>
                <Body>• {affected.bookings > 0 ? `${affected.bookings} réservation(s) (${affected.seats} place(s)) seront annulées.` : 'Aucune réservation en cours.'}</Body>
                <Body>• Les passagers sont prévenus et remboursés intégralement, sans pénalité.</Body>
                <Body>• Une recherche de trajet de remplacement leur est proposée.</Body>
              </Card>
              {error && <Banner>{error}</Banner>}
              <Button title="Confirmer l’annulation du trajet" variant="danger" onPress={() => { setError(null); cancel.mutate(); }} loading={cancel.isPending} />
              <Button title="Garder le trajet" variant="secondary" onPress={() => router.back()} />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
