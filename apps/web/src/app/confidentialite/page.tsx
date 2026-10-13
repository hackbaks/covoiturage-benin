import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { LEGAL_TEXTS } from '@/data/legal';

export const metadata: Metadata = { title: LEGAL_TEXTS.confidentialite.title };

export default function PrivacyPage() {
  return <LegalPage text={LEGAL_TEXTS.confidentialite} />;
}
