import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { LEGAL_TEXTS } from '@/data/legal';
import { loadSiteLegal } from '@/lib/legal-source';

export const metadata: Metadata = { title: LEGAL_TEXTS.confidentialite.title };

export default async function PrivacyPage() {
  const text = await loadSiteLegal('confidentialite');
  return <LegalPage text={text} validated={text.validated} />;
}
