import type { Metadata } from 'next';
import { Transactions } from '@/components/finance/Transactions';

export const metadata: Metadata = { title: 'Transactions', robots: { index: false } };

export default function TransactionsPage() {
  return <Transactions />;
}
