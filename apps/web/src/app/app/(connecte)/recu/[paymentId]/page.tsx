import type { Metadata } from 'next';
import { ReceiptView } from '@/components/payments/ReceiptView';

export const metadata: Metadata = { title: 'Reçu', robots: { index: false } };

export default async function ReceiptPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  return <ReceiptView paymentId={paymentId} />;
}
