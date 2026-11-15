import type { Metadata } from 'next';
import { Replacement } from '@/components/bookings/Replacement';

export const metadata: Metadata = { title: 'Trajet annulé', robots: { index: false } };

export default async function ReplacementPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <Replacement bookingId={bookingId} />;
}
