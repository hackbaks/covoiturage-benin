import type { Metadata } from 'next';
import { Report } from '@/components/safety/Report';

export const metadata: Metadata = { title: 'Signaler une personne', robots: { index: false } };

type Search = { bookingId?: string; tripId?: string; targetId?: string };

export default async function ReportPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { bookingId, tripId, targetId } = await searchParams;
  return <Report bookingId={bookingId} tripId={tripId} targetId={targetId} />;
}
