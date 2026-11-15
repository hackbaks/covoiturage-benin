import type { Metadata } from 'next';
import { Incidents } from '@/components/incidents/Incidents';

export const metadata: Metadata = { title: 'Mes signalements', robots: { index: false } };

export default function IncidentsPage() {
  return <Incidents />;
}
