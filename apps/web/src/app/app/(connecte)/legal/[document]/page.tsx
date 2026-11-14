import type { Metadata } from 'next';
import { LegalView } from '@/components/legal/LegalView';

export const metadata: Metadata = { title: 'Texte juridique', robots: { index: false } };

export default async function LegalPage({ params }: { params: Promise<{ document: string }> }) {
  const { document } = await params;
  return <LegalView document={document} />;
}
