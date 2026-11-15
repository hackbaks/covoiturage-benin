import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { HistoryItem, Page } from '@/lib/api-types';
import { formatXof } from '@/lib/format';
import { amountSign, periodStart } from '@/lib/transactions';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page_ from '@/app/app/(connecte)/transactions/page';
import { Transactions } from '@/components/finance/Transactions';

const item = (over: Partial<HistoryItem> = {}): HistoryItem => ({ type: 'PAYMENT', id: 'a', paymentId: 'pay1', at: '2030-01-01T07:00:00.000Z', amountXof: 3000, status: 'HELD', tripId: 't1', route: 'Porto-Novo → Cotonou', priceXof: 3000, commissionXof: 300, driverNetXof: 2700, ...over });
const render = (items?: HistoryItem[]) => {
  const qc = new QueryClient();
  if (items) qc.setQueryData(['transactions', 'ALL', '90', ''], { items, total: items.length, take: 50, skip: 0 } satisfies Page<HistoryItem>);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><Transactions /></QueryClientProvider>);
};

describe('Transactions', () => {
  it('propose les filtres et l’export', () => {
    const html = render([]);
    for (const s of ['Transactions', 'Paiements', 'Remboursements', 'Reversements', '30 jours', '90 jours', 'Reçus', 'Échoués', 'Exporter en CSV']) expect(html).toContain(s);
    expect(html).toContain('Aucune transaction');
  });

  it('détaille un paiement avec commission, net conducteur et reçu', () => {
    const html = render([item(), item({ id: 'b', type: 'REFUND', amountXof: 1000, reason: 'Trajet annulé' }), item({ id: 'c', status: 'FAILED', paymentId: 'pay3' })]);
    for (const s of ['3 transactions', `− ${formatXof(3000)}`, `+ ${formatXof(1000)}`, 'Motif : Trajet annulé', `commission ${formatXof(300)}`, `net conducteur ${formatXof(2700)}`, 'href="/app/recu/pay1"']) expect(html).toContain(s);
    expect(html).not.toContain('href="/app/recu/pay3"'); // pas de reçu pour un paiement échoué
  });

  it('chaque lien mène à une page qui existe', () => {
    for (const href of [...render([item()]).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) expect(pageExists(href), href).toBe(true);
  });

  it('signe et début de période', () => {
    expect(amountSign('PAYMENT')).toBe('−');
    expect(amountSign('REFUND')).toBe('+');
    expect(amountSign('PAYOUT')).toBe('+');
    const now = new Date('2030-04-01T00:00:00Z');
    expect(periodStart('30', now)?.toISOString()).toBe('2030-03-02T00:00:00.000Z');
    expect(periodStart('ALL', now)).toBeUndefined();
  });

  it('la page se rend', () => expect(Page_()).toBeTruthy());
});
