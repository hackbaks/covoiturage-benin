import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Receipt } from '@/lib/api-types';
import { formatXof } from '@/lib/format';
import { receiptText } from '@/lib/receipt';

import ReceiptPage from '@/app/app/(connecte)/recu/[paymentId]/page';
import { ReceiptView } from '@/components/payments/ReceiptView';

const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  receiptNumber: 'R-2026-0042', issuedAt: '2026-11-14T10:00:00.000Z', paymentId: 'p1', status: 'HELD',
  trip: { id: 't1', from: 'Cotonou', to: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', seats: 2, pricePerSeatXof: 1500 },
  passenger: 'Awa', driver: 'Koffi', method: 'MTN_MOMO', payerPhoneMasked: '+229 •• •• •• 00',
  amounts: { subtotalXof: 3000, commissionXof: 300, passengerPaysXof: 3000, driverNetXof: 2700, refundedXof: 0 }, refunds: [], payout: null, ...over,
});
const render = (r: Receipt) => {
  const qc = new QueryClient();
  qc.setQueryData(['receipt', r.paymentId], r);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <ReceiptView paymentId={r.paymentId} />
    </QueryClientProvider>,
  );
};

describe('Texte du reçu', () => {
  it('reprend les lignes du mobile', () => {
    const lines = receiptText(receipt()).split('\n');
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe('Reçu R-2026-0042');
    expect(lines[2]).toContain('Trajet : Cotonou → Porto-Novo');
    expect(lines[3]).toBe(`2 place(s) × ${formatXof(1500)}`);
    expect(lines[4]).toBe(`Total payé : ${formatXof(3000)}`);
    expect(lines[5]).toBe(`Commission de la plateforme : ${formatXof(300)}`);
  });

  it('ajoute le remboursement seulement s’il y en a un', () => {
    expect(receiptText(receipt())).not.toContain('Remboursé');
    expect(receiptText(receipt({ amounts: { ...receipt().amounts, refundedXof: 3000 } }))).toContain(`Remboursé : ${formatXof(3000)}`);
  });
});

describe('Écran du reçu', () => {
  it('affiche numéro, trajet, montants, moyen de paiement masqué et partage', () => {
    const html = render(receipt());
    for (const s of ['Reçu', 'R-2026-0042', 'Cotonou → Porto-Novo', 'Passager', 'Awa', 'Koffi', 'Commission de la plateforme', 'Total payé', 'MTN Mobile Money · +229 •• •• •• 00', 'Partager le reçu']) expect(html).toContain(s);
  });

  it('liste les remboursements avec leur date', () => {
    const html = render(receipt({ refunds: [{ id: 'f1', amountXof: 3000, processedAt: '2026-11-15T10:00:00.000Z', reason: 'annulation' }] }));
    expect(html).toContain('Remboursement du');
    expect(html).toContain(formatXof(3000));
  });

  it('gère les noms et le numéro absents', () => {
    const html = render(receipt({ passenger: null, driver: null, payerPhoneMasked: null }));
    expect(html).toContain('—');
    expect(html).toContain('MTN Mobile Money');
    expect(html).not.toContain('•');
  });

  it('transmet l’identifiant du paiement', async () => {
    const ui = (await ReceiptPage({ params: Promise.resolve({ paymentId: 'p9' }) })) as React.ReactElement<{ paymentId: string }>;
    expect(ui.props.paymentId).toBe('p9');
  });
});
