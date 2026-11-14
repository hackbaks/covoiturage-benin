import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Quote, ReservationItem } from '@/lib/api-types';
import { IDEMPOTENCY_PATTERN, startAttempt } from '@/lib/payment';
import { clearAttempt, loadAttempt, saveAttempt } from '@/lib/payment-attempt';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import PaymentPage from '@/app/app/(connecte)/paiement/[bookingId]/page';
import { PaymentView } from '@/components/payments/PaymentView';
import { formatXof } from '@/lib/format';

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
};

describe('Clé d’idempotence conservée entre deux chargements de la page', () => {
  it('une nouvelle réservation reçoit une clé valide, mémorisée', () => {
    const s = memory();
    const a = loadAttempt(s, 'b1');
    expect(IDEMPOTENCY_PATTERN.test(a.key)).toBe(true);
    expect(s.data.get('cb_pay_attempt_b1')).toBe(a.key);
  });

  it('un rechargement de la page retrouve la MÊME clé (pas de second débit possible)', () => {
    const s = memory();
    expect(loadAttempt(s, 'b1').key).toBe(loadAttempt(s, 'b1').key);
  });

  it('chaque réservation a sa propre clé', () => {
    const s = memory();
    expect(loadAttempt(s, 'b1').key).not.toBe(loadAttempt(s, 'b2').key);
  });

  it('une valeur mémorisée invalide ou falsifiée est remplacée', () => {
    const s = memory();
    s.setItem('cb_pay_attempt_b1', 'x; DROP TABLE');
    const a = loadAttempt(s, 'b1');
    expect(IDEMPOTENCY_PATTERN.test(a.key)).toBe(true);
    expect(a.key).not.toContain('DROP');
  });

  it('après un échec confirmé, la nouvelle clé remplace l’ancienne ; une fois réglé, on efface', () => {
    const s = memory();
    const first = loadAttempt(s, 'b1');
    const retry = startAttempt();
    saveAttempt(s, 'b1', retry);
    expect(loadAttempt(s, 'b1').key).toBe(retry.key);
    expect(retry.key).not.toBe(first.key);
    clearAttempt(s, 'b1');
    expect(s.data.has('cb_pay_attempt_b1')).toBe(false);
  });

  it('fonctionne sans stockage (navigation privée) sans lever d’erreur', () => {
    const broken = { getItem: () => { throw new Error('refusé'); }, setItem: () => { throw new Error('refusé'); }, removeItem: () => { throw new Error('refusé'); } };
    expect(IDEMPOTENCY_PATTERN.test(loadAttempt(broken, 'b1').key)).toBe(true);
    expect(() => clearAttempt(broken, 'b1')).not.toThrow();
    expect(IDEMPOTENCY_PATTERN.test(loadAttempt(undefined, 'b1').key)).toBe(true);
  });
});

const booking = (over: Partial<ReservationItem> = {}): ReservationItem => ({
  id: 'b1', tripId: 't1', seats: 2, status: 'AWAITING_PAYMENT', pickupLabel: null, dropoffLabel: null, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(), completedAt: null, createdAt: '2026-11-14T10:00:00Z', phase: 'UPCOMING',
  trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', status: 'SCHEDULED', fareXof: 1500 },
  driver: { id: 'd1', firstName: 'Koffi' }, vehicle: null, reviewGiven: null, reviewReceived: null, ...over,
});
const quote: Quote = {
  priceXof: 1500, seats: 2, subtotalXof: 3000, commissionXof: 300, passengerPaysXof: 3000, driverNetXof: 2700,
  commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentRequired: true, cancellationPolicy: { tiers: [] },
};
const render = (b: ReservationItem, q?: Quote) => {
  const qc = new QueryClient();
  qc.setQueryData(['reservation', b.id], b);
  if (q) qc.setQueryData(['quote', b.tripId, b.seats], q);
  qc.setQueryData(['me'], { id: 'u1', phone: '+2290197000000', firstName: 'Awa' });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <PaymentView bookingId={b.id} />
    </QueryClientProvider>,
  );
};

describe('Écran de paiement', () => {
  it('propose montant, trois moyens de paiement, numéro prérempli et délai (textes du mobile)', () => {
    const html = render(booking(), quote);
    for (const s of ['Payer ma réservation', 'Cotonou → Porto-Novo', 'Tu as encore', 'Passé ce délai, la demande expire sans rien débiter.', 'Total à payer', 'MTN Mobile Money', 'Moov Money', 'Orange Money', 'Numéro Mobile Money à débiter', 'Ce numéro n’est conservé que masqué.', 'value="+2290197000000"']) expect(html).toContain(s);
    expect(html).toContain(`Payer ${formatXof(3000)}`);
    expect(html).not.toContain('Commission</span>'); // à la charge du conducteur : n'augmente pas le total
  });

  it('affiche la commission quand le passager la paie', () => {
    expect(render(booking(), { ...quote, commission: { mode: 'PERCENT', value: 10, chargedTo: 'PASSENGER' } })).toContain('>Commission<');
  });

  it('délai dépassé : message et bouton désactivé', () => {
    const html = render(booking({ expiresAt: '2026-01-01T00:00:00.000Z' }), quote);
    expect(html).toContain('Le délai de paiement est dépassé : refais ta demande de réservation.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Payer/);
  });

  it('réservation qui n’attend plus de paiement : renvoie vers la réservation', () => {
    const html = render(booking({ status: 'PENDING' }));
    expect(html).toContain('Cette réservation n’attend plus de paiement.');
    expect(html).toContain('href="/app/reservation/b1"');
    expect(html).not.toContain('Numéro Mobile Money');
  });

  it('chaque lien de l’écran mène à une page qui existe', async () => {
    const { existsSync } = await import('node:fs');
    const path = await import('node:path');
    for (const b of [booking(), booking({ status: 'PENDING' })]) {
      for (const href of [...render(b, quote).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) {
        const parts = href.replace('/app/', '').split('/');
        const dir = path.resolve(__dirname, '../app/app/(connecte)');
        expect(existsSync(path.join(dir, ...parts, 'page.tsx')) || existsSync(path.join(dir, ...parts.slice(0, -1), '[id]', 'page.tsx')), href).toBe(true);
      }
    }
  });

  it('transmet l’identifiant de la réservation', async () => {
    const ui = (await PaymentPage({ params: Promise.resolve({ bookingId: 'b7' }) })) as React.ReactElement<{ bookingId: string }>;
    expect(ui.props.bookingId).toBe('b7');
  });
});
