import type { Metadata } from 'next';
import { CancelBooking } from '@/components/bookings/CancelBooking';

export const metadata: Metadata = { title: 'Annuler la réservation', robots: { index: false } };

export default async function CancelPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <CancelBooking bookingId={bookingId} />;
}
