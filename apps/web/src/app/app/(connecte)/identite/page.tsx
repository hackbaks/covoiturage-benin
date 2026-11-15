import type { Metadata } from 'next';
import { Identity } from '@/components/trust/Identity';

export const metadata: Metadata = { title: 'Vérification d’identité', robots: { index: false } };

export default function IdentityPage() {
  return <Identity />;
}
