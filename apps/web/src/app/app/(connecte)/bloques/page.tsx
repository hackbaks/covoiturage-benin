import type { Metadata } from 'next';
import { Blocked } from '@/components/safety/Blocked';

export const metadata: Metadata = { title: 'Personnes bloquées', robots: { index: false } };

export default function BlockedPage() {
  return <Blocked />;
}
