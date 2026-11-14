'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/controls';
import { KeyValue } from '@/components/ui/extras';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, Card, H1, H2, Screen } from '@/components/ui/kit';
import { formatDateTime } from '@/lib/datetime';
import { getReceipt } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { formatXof } from '@/lib/format';
import { methodLabel } from '@/lib/payment';
import { receiptText } from '@/lib/receipt';
import { shareText } from '@/lib/reservation';
import type { Receipt } from '@/lib/api-types';

function ReceiptBody({ r }: { r: Receipt }) {
  const [notice, setNotice] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);

  async function share() {
    setNotice(null);
    try {
      if ((await shareText(receiptText(r))) === 'copied') setNotice({ tone: 'good', text: 'Reçu copié dans le presse-papiers.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: errorMessage(e, 'Partage impossible. Réessaie.') });
    }
  }

  return (
    <>
      <H1>Reçu</H1>
      <Body muted>
        {r.receiptNumber} · {formatDateTime(r.issuedAt)}
      </Body>
      <Card as="section">
        <H2>
          {r.trip.from} → {r.trip.to}
        </H2>
        <Body muted>{formatDateTime(r.trip.departureAt)}</Body>
        <KeyValue label="Passager" value={r.passenger ?? '—'} />
        <KeyValue label="Conducteur" value={r.driver ?? '—'} />
        <KeyValue label={`${r.trip.seats} place(s) × ${formatXof(r.trip.pricePerSeatXof)}`} value={formatXof(r.amounts.subtotalXof)} />
        <KeyValue label="Commission de la plateforme" value={formatXof(r.amounts.commissionXof)} />
        <KeyValue strong label="Total payé" value={formatXof(r.amounts.passengerPaysXof)} />
        <KeyValue label="Moyen de paiement" value={`${methodLabel(r.method)}${r.payerPhoneMasked ? ` · ${r.payerPhoneMasked}` : ''}`} />
        {r.refunds.map((f) => (
          <KeyValue key={f.id} label={`Remboursement${f.processedAt ? ` du ${formatDateTime(f.processedAt)}` : ''}`} value={formatXof(f.amountXof)} />
        ))}
      </Card>
      {notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}
      <Button title="Partager le reçu" variant="secondary" onClick={() => void share()} />
    </>
  );
}

/** Reçu d'un paiement (jumeau de app/receipt/[paymentId].tsx du mobile). */
export function ReceiptView({ paymentId }: { paymentId: string }) {
  const query = useQuery({ queryKey: ['receipt', paymentId], queryFn: () => getReceipt(paymentId) });
  return (
    <Screen>
      <QueryView query={query}>{(r) => <ReceiptBody r={r} />}</QueryView>
    </Screen>
  );
}
