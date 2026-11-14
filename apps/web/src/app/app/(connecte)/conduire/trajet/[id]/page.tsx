import type { Metadata } from 'next';
import { DriverTripDetail } from '@/components/driver/DriverTripDetail';

export const metadata: Metadata = { title: 'Mon trajet', robots: { index: false } };

export default async function DriverTripPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DriverTripDetail id={id} />;
}
