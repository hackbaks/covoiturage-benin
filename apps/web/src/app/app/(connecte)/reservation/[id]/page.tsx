import type { Metadata } from 'next';
import { BookingDetail } from '@/components/bookings/BookingDetail';

export const metadata: Metadata = { title: 'Ma réservation', robots: { index: false } };

export default async function BookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingDetail id={id} />;
}
