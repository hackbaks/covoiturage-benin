import type { Metadata } from 'next';
import { PaymentView } from '@/components/payments/PaymentView';

export const metadata: Metadata = { title: 'Paiement', robots: { index: false } };

export default async function PaymentPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  return <PaymentView bookingId={bookingId} />;
}
