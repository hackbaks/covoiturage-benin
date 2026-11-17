import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { SITE_PAGES } from '@/data/legal-site';

export const metadata: Metadata = { title: SITE_PAGES['cookies'].title };

export default function CookiesPage() {
  return <LegalPage text={SITE_PAGES['cookies']} />;
}
