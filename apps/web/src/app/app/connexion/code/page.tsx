import type { Metadata } from 'next';
import { CodeForm } from '@/components/auth/CodeForm';

export const metadata: Metadata = { title: 'Code de connexion', robots: { index: false } };

export default async function CodePage({ searchParams }: { searchParams: Promise<{ retour?: string }> }) {
  const { retour } = await searchParams;
  return <CodeForm retour={retour} />;
}
