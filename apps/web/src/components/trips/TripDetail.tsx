'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ReserveCard } from '@/components/trips/ReserveCard';
import { CompatibilityBlock, DriverBlock, PoliciesBlock, QuoteBlock, VehicleBlock } from '@/components/trips/TripDetailBlocks';
import { useLiveSeats } from '@/components/trips/TripCard';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, H1, Row, Screen } from '@/components/ui/kit';
import type { SearchResult } from '@/lib/api-types';
import { formatDateTime } from '@/lib/datetime';
import { getTrip, getReputation } from '@/lib/endpoints';
import { getQuote } from '@/lib/endpoints-features';
import { searchHintKey } from '@/lib/search';

/** Nombre de places de la recherche d'origine (`?places=`), borné à 1–4 (l'adresse est modifiable par l'utilisateur). */
export function placesFrom(value: string | undefined): number {
  return Math.min(4, Math.max(1, Math.trunc(Number(value)) || 1));
}

/** Détail d'un trajet (jumeau de app/trip/[id].tsx du mobile) : prix, compatibilité, véhicule, conducteur, politique d'annulation. */
export function TripDetail({ id, places }: { id: string; places?: string }) {
  const qc = useQueryClient();
  const [seats, setSeats] = useState(placesFrom(places));
  const trip = useQuery({ queryKey: ['trip', id], queryFn: () => getTrip(id) });
  const reputation = useQuery({ queryKey: ['reputation', trip.data?.driverId], queryFn: () => getReputation(trip.data!.driverId), enabled: !!trip.data });
  const quote = useQuery({ queryKey: ['quote', id, seats], queryFn: () => getQuote(id, seats), enabled: !!trip.data && trip.data.status === 'SCHEDULED' });
  const live = useLiveSeats(id, trip.data?.seatsAvailable ?? 0);
  const hint = qc.getQueryData<SearchResult>(searchHintKey(id));

  return (
    <Screen>
      <QueryView query={trip}>
        {(t) => {
          const open = t.status === 'SCHEDULED' && live.seats > 0;
          return (
            <>
              <H1>
                {t.originLabel} → {t.destinationLabel}
              </H1>
              <Body>{formatDateTime(t.departureAt)}</Body>
              <Row wrap>
                <Badge text={open ? `${live.seats} place${live.seats > 1 ? 's' : ''} restante${live.seats > 1 ? 's' : ''}` : 'Complet'} tone={open ? 'good' : 'bad'} />
                {t.status === 'DRAFT' ? <Badge text="Brouillon" tone="neutral" /> : null}
              </Row>

              <QuoteBlock quote={quote.data} loading={quote.isPending && quote.fetchStatus !== 'idle'} />
              <CompatibilityBlock hint={hint} />
              <VehicleBlock vehicle={t.vehicle} />
              <DriverBlock
                trip={t}
                reviewsHref={t.driver ? `/app/evaluations/${t.driver.id}` : undefined}
                summary={{
                  rating: reputation.data?.rating ?? t.driver?.rating,
                  ratingCount: reputation.data?.ratingCount ?? t.driver?.ratingCount ?? 0,
                  completedTrips: reputation.data?.completedTripsAsDriver,
                  comments: reputation.data?.comments ?? [],
                }}
              />
              {t.notes ? (
                <Card>
                  <Body>{t.notes}</Body>
                </Card>
              ) : null}
              <PoliciesBlock quote={quote.data} trip={t} />
              {open ? (
                <ReserveCard tripId={id} liveSeats={live.seats} initialSeats={seats} quote={quote.data} onSeatsChange={setSeats} />
              ) : (
                <Banner tone="warn">Ce trajet n’est plus disponible à la réservation.</Banner>
              )}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
