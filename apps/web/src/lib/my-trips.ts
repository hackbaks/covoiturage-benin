import type { DriverTripItem } from './api-types';

export type TripsTab = 'upcoming' | 'past' | 'drafts';

/** Revenu brut estimé d'un trajet terminé (avant commission) : les montants exacts sont dans « Reversements ». */
export function grossEstimate(t: Pick<DriverTripItem, 'seatsBooked' | 'fareXof' | 'status'>): number | null {
  return t.status === 'COMPLETED' && t.fareXof !== null && t.seatsBooked ? t.seatsBooked * t.fareXof : null;
}

/** Les brouillons n'apparaissent que dans leur onglet. */
export const visibleTrips = (items: DriverTripItem[], tab: TripsTab): DriverTripItem[] =>
  items.filter((x) => (tab === 'upcoming' ? x.status !== 'DRAFT' : true));
