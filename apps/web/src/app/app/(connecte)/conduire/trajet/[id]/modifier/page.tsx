import type { Metadata } from 'next';
import { TripEdit } from '@/components/trips/TripEdit';

export const metadata: Metadata = { title: 'Modifier le trajet', robots: { index: false } };

export default async function TripEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TripEdit id={id} />;
}
