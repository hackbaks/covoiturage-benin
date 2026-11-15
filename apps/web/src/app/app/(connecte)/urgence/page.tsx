import type { Metadata } from 'next';
import { Sos } from '@/components/safety/Sos';

export const metadata: Metadata = { title: 'Besoin d’aide ?', robots: { index: false } };

export default async function SosPage({ searchParams }: { searchParams: Promise<{ tripId?: string }> }) {
  const { tripId } = await searchParams;
  return <Sos tripId={tripId} />;
}
