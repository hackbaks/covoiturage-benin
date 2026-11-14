import type { Metadata } from 'next';
import { ReviewForm } from '@/components/bookings/ReviewForm';

export const metadata: Metadata = { title: 'Évaluer le trajet', robots: { index: false } };

export default async function ReviewPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <ReviewForm bookingId={bookingId} />;
}
