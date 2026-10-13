import type { Metadata } from 'next';
import { ReviewQueue, isDisputed, type ReviewRow } from '@/components/ReviewQueue';
import { SectionTabs } from '@/components/SectionTabs';
import { PageHeader, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { deleteReview, moderateReview } from './actions';

export const metadata: Metadata = { title: 'Avis à modérer' };

const TABS = [
  { href: '/reviews', label: 'Commentaires à modérer' },
  { href: '/reviews?view=disputes', label: 'Contestations en attente' },
];

export default async function Reviews({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const view = oneOf((await searchParams).view, ['disputes'] as const);
  const all = await apiOrThrow<ReviewRow[]>(EP.reviewsPending);
  const rows = view === 'disputes' ? all.filter(isDisputed) : all;

  return (
    <>
      <PageHeader title="Évaluations" subtitle="Un commentaire n’est visible qu’une fois conservé. Refuser le supprime ; la note chiffrée est conservée. Supprimer l’évaluation retire aussi la note." />
      <SectionTabs tabs={TABS} current={view === 'disputes' ? TABS[1].href : TABS[0].href} label="Évaluations" />
      {view === 'disputes' && all.length > 0 && rows.length === 0 && (
        <p className="muted">Aucune contestation identifiée parmi les {all.length} commentaires en attente.</p>
      )}
      <ReviewQueue rows={rows} moderate={moderateReview} remove={deleteReview} />
    </>
  );
}
