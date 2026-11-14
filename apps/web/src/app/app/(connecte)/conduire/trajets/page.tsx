import type { Metadata } from 'next';
import { DriverTrips } from '@/components/driver/DriverTrips';

export const metadata: Metadata = { title: 'Mes trajets', robots: { index: false } };

export default function DriverTripsPage() {
  return <DriverTrips />;
}
