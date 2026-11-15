import type { Metadata } from 'next';
import { DriverCancel } from '@/components/driver/DriverCancel';

export const metadata: Metadata = { title: 'Annuler le trajet', robots: { index: false } };

export default async function DriverCancelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DriverCancel id={id} />;
}
