import { Reveal } from '@covoiturage/design-system/web/Reveal';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DocumentRequirementsList } from '@/components/DocumentRequirements';
import { PageHero, Section } from '@/components/layout';
import { loadDocumentsByCountry } from '@/lib/stage8-api';

export const metadata: Metadata = { title: 'Pièces demandées aux conducteurs' };
export const dynamic = 'force-dynamic';

/** D4 : pièces exigées avant de publier, par pays (GET /countries/:id/document-requirements). */
export default async function DriverDocumentsPage() {
  const result = await loadDocumentsByCountry();
  return (
    <>
      <PageHero eyebrow="Conducteurs" title="Pièces demandées aux conducteurs" lead="Avant de publier un trajet, un conducteur transmet les pièces exigées dans son pays. La liste ci-dessous est celle qui s’applique aujourd’hui." />
      <Section titleId="liste" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="liste">Liste par pays</h2>
          <DocumentRequirementsList result={result} />
          <p>
            Pour la démarche complète, voir <Link href="/devenir-conducteur">Devenir conducteur</Link>.
          </p>
        </Reveal>
      </Section>
    </>
  );
}
