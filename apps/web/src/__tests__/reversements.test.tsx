import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PayoutsResponse } from '@/lib/api-types';
import { formatXof } from '@/lib/format';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/reversements/page';
import { Payouts } from '@/components/finance/Payouts';

const data = (items: PayoutsResponse['items']): PayoutsResponse => ({ upcomingXof: 4000, frozenXof: 1000, paidXof: 9000, items, take: 50, skip: 0 });
const item = (over: Partial<PayoutsResponse['items'][number]> = {}): PayoutsResponse['items'][number] =>
  ({ id: 'p1', paymentId: 'pay1', amountXof: 2700, status: 'HELD', scheduledFor: '2030-01-02T10:00:00.000Z', paidAt: null, priceXof: 3000, commissionXof: 300, trip: 'Porto-Novo → Cotonou', tripId: 't1', ...over });
const render = (d: PayoutsResponse) => {
  const qc = new QueryClient();
  qc.setQueryData(['payouts'], d);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><Payouts /></QueryClientProvider>);
};

describe('Mes reversements', () => {
  it('affiche le résumé et le détail commission / reversement', () => {
    const html = render(data([item(), item({ id: 'p2', paidAt: '2029-12-30T10:00:00.000Z', status: 'RELEASED' })]));
    for (const s of ['Mes reversements', 'Déjà reversé', formatXof(9000), 'À venir', formatXof(4000), 'Gelé (litige en cours)', formatXof(1000), 'Porto-Novo → Cotonou', 'Prix du trajet', formatXof(3000), 'Commission', formatXof(300), 'Reversement', formatXof(2700), 'Prévu le', 'Versé le']) expect(html).toContain(s);
  });

  it('sans reversement : état vide', () => expect(render(data([]))).toContain('Tu seras payé après chaque trajet réalisé, commission déduite.'));

  it('la page se rend', () => expect(Page()).toBeTruthy());

  it('les accès depuis Conduire et Mes trajets mènent à une page existante', () => {
    expect(pageExists('/app/reversements')).toBe(true);
  });
});
