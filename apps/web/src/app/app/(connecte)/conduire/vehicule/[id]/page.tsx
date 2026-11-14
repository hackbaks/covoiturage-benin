import type { Metadata } from 'next';
import { VehicleDetail } from '@/components/driver/VehicleDetail';

export const metadata: Metadata = { title: 'Mon véhicule', robots: { index: false } };

export default async function VehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <VehicleDetail id={id} />;
}
