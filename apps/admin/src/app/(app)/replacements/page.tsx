import type { Metadata } from 'next';
import { ReplacementSummaryView, ReplacementTable } from '@/components/OpsViews';
import { PageHeader, Pager, intParam } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { replacementItems, summarizeReplacements } from '@/lib/ops';

export const metadata: Metadata = { title: 'Remplacements' };

export default async function Replacements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const skip = intParam((await searchParams).skip, 0, 0, 100_000);
  const take = 25;
  const items = replacementItems(await apiOrThrow<unknown>(EP.replacements, { take, skip }));

  return (
    <>
      <PageHeader title="Remplacements" subtitle="Annulations de trajets confirmés : recherche d’une alternative, transferts et remboursements automatiques" />
      <ReplacementSummaryView s={summarizeReplacements(items)} />
      <p className="muted small">Les compteurs portent sur la page affichée. Aucun paiement supplémentaire n’est prélevé sans le consentement du passager ; sans alternative, le remboursement est intégral.</p>
      <ReplacementTable items={items} />
      <Pager path="/replacements" query={{}} take={take} skip={skip} count={items.length} />
    </>
  );
}
