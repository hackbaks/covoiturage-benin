import type { Metadata } from 'next';
import { DriveHub } from '@/components/driver/DriveHub';

export const metadata: Metadata = { title: 'Conduire', robots: { index: false } };

export default function ConduirePage() {
  return <DriveHub />;
}
