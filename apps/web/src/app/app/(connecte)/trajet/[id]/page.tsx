import type { Metadata } from 'next';
import { TripDetail } from '@/components/trips/TripDetail';

export const metadata: Metadata = { title: 'Détail du trajet', robots: { index: false } };

export default async function TripPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ places?: string | string[] }> }) {
  const { id } = await params;
  const { places } = await searchParams;
  return <TripDetail id={id} places={Array.isArray(places) ? places[0] : places} />;
}
