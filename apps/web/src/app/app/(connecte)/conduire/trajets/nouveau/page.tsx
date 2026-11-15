import type { Metadata } from 'next';
import { TripNew } from '@/components/trips/TripNew';

export const metadata: Metadata = { title: 'Proposer un trajet', robots: { index: false } };

export default function TripNewPage() {
  return <TripNew />;
}
