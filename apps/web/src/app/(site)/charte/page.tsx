import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { LEGAL_TEXTS } from '@/data/legal';
import { loadSiteLegal } from '@/lib/legal-source';

export const metadata: Metadata = { title: LEGAL_TEXTS.charte.title };

export default async function CharterPage() {
  const text = await loadSiteLegal('charte');
  return <LegalPage text={text} validated={text.validated} />;
}
