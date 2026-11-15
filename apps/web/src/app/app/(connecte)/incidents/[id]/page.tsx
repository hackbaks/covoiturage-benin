import type { Metadata } from 'next';
import { IncidentDetail } from '@/components/incidents/IncidentDetail';

export const metadata: Metadata = { title: 'Mon signalement', robots: { index: false } };

export default async function IncidentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IncidentDetail id={id} />;
}
