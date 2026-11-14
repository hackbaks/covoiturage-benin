import type { Metadata } from 'next';
import { VehiclesList } from '@/components/driver/VehiclesList';

export const metadata: Metadata = { title: 'Mes véhicules', robots: { index: false } };

export default function VehiclesPage() {
  return <VehiclesList />;
}
