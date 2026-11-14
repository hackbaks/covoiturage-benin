import type { Metadata } from 'next';
import { VehicleNew } from '@/components/driver/VehicleNew';

export const metadata: Metadata = { title: 'Ajouter un véhicule', robots: { index: false } };

export default function VehicleNewPage() {
  return <VehicleNew />;
}
