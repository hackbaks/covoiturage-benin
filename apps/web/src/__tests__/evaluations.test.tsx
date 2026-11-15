import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Page, RatingItem, RatingSummary } from '@/lib/api-types';
import { canSendDispute, MIN_REASON, ratingBadge, ratingTone } from '@/lib/ratings';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import RatingsPage from '@/app/app/(connecte)/evaluations/[userId]/page';
import { Ratings } from '@/components/ratings/Ratings';

const summary: RatingSummary = { average: 4.5, count: 12, distribution: {}, criteria: { punctuality: 4.8, respect: 4.2, driving: null }, recentComments: [] };
const item = (over: Partial<RatingItem> = {}): RatingItem => ({ id: 'r1', rating: 5, punctuality: 5, respect: 5, communication: null, driving: null, commitment: null, tripQuality: null, comment: 'Très ponctuel', createdAt: '2030-01-01T07:00:00.000Z', fromRole: 'PASSENGER', authorFirstName: 'Awa', ...over }) as RatingItem;
const render = (items: RatingItem[], meId: string) => {
  const qc = new QueryClient();
  qc.setQueryData(['me'], { id: meId });
  qc.setQueryData(['rating-summary', 'u1'], summary);
  qc.setQueryData(['ratings', 'u1'], { items, total: items.length, take: 20, skip: 0 } satisfies Page<RatingItem>);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><Ratings userId="u1" /></QueryClientProvider>);
};

describe('Évaluations d’un membre', () => {
  it('affiche la note, les critères non nuls et les avis', () => {
    const html = render([item(), item({ id: 'r2', rating: 2, comment: null, fromRole: 'DRIVER' })], 'autre');
    for (const s of ['Évaluations', '4,8/5', '4,2/5', '5/5 · passager', '2/5 · conducteur', '« Très ponctuel »', 'Aucun commentaire publié.', 'Awa']) expect(html).toContain(s);
    expect(html.match(/\/5<\/span>|\/5</g)?.length ?? 0).toBeGreaterThan(0);
    expect(html).not.toContain('Contester');
  });

  it('le membre peut contester ses propres évaluations', () => {
    expect(render([item()], 'u1')).toContain('Contester cette évaluation');
  });

  it('sans avis : état vide', () => expect(render([], 'u1')).toContain('Les avis apparaissent après les trajets réalisés.'));

  it('teintes et contestation', () => {
    expect([ratingTone(5), ratingTone(4), ratingTone(3), ratingTone(2)]).toEqual(['good', 'good', 'warn', 'bad']);
    expect(ratingBadge({ rating: 4, fromRole: 'DRIVER' })).toBe('4/5 · conducteur');
    expect(MIN_REASON).toBe(5);
    expect(canSendDispute('    ab ')).toBe(false);
    expect(canSendDispute('trop injuste')).toBe(true);
  });

  it('la page se rend et existe', async () => {
    expect(pageExists('/app/evaluations/u1')).toBe(true);
    expect(await RatingsPage({ params: Promise.resolve({ userId: 'u1' }) })).toBeTruthy();
  });
});
