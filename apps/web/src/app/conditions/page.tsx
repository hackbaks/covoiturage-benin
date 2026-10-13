import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { LEGAL_TEXTS } from '@/data/legal';

export const metadata: Metadata = { title: LEGAL_TEXTS.conditions.title };

export default function TermsPage() {
  return <LegalPage text={LEGAL_TEXTS.conditions} />;
}
