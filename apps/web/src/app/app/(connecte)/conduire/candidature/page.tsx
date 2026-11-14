import type { Metadata } from 'next';
import { DriverApply } from '@/components/driver/DriverApply';

export const metadata: Metadata = { title: 'Devenir conducteur', robots: { index: false } };

export default function DriverApplyPage() {
  return <DriverApply />;
}
