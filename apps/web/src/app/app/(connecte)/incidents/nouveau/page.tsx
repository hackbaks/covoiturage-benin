import type { Metadata } from 'next';
import { NewIncident } from '@/components/incidents/NewIncident';

export const metadata: Metadata = { title: 'Signaler un incident', robots: { index: false } };

type Search = { bookingId?: string; tripId?: string; category?: string };

export default async function NewIncidentPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { bookingId, tripId, category } = await searchParams;
  return <NewIncident bookingId={bookingId} tripId={tripId} category={category} />;
}
