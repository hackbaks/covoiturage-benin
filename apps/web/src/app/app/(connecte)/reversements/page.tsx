import type { Metadata } from 'next';
import { Payouts } from '@/components/finance/Payouts';

export const metadata: Metadata = { title: 'Mes reversements', robots: { index: false } };

export default function PayoutsPage() {
  return <Payouts />;
}
