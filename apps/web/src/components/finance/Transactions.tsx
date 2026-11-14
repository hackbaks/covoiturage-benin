'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink, Chips } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, Empty, H1, Row, Screen } from '@/components/ui/kit';
import type { HistoryItem } from '@/lib/api-types';
import { formatDateTime } from '@/lib/datetime';
import { download } from '@/lib/download-client';
import { exportTransactionsCsv, transactionsHistory } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { formatXof } from '@/lib/format';
import { PAYMENT_STATUS_LABELS, paymentTone, TRANSACTION_TYPE_LABELS } from '@/lib/labels';
import { amountSign, PERIODS, periodStart, STATUSES, TYPES, type Period, type TypeFilter } from '@/lib/transactions';

function Line({ i }: { i: HistoryItem }) {
  return (
    <Card as="article">
      <Row wrap>
        <Badge text={TRANSACTION_TYPE_LABELS[i.type]} tone="neutral" />
        <Badge text={PAYMENT_STATUS_LABELS[i.status] ?? i.status} tone={paymentTone(i.status)} />
      </Row>
      <Body>
        <strong>
          {amountSign(i.type)} {formatXof(i.amountXof)}
        </strong>
      </Body>
      <Body muted>{i.route}</Body>
      <Body muted small>
        {formatDateTime(i.at)}
      </Body>
      {i.type === 'PAYMENT' && i.priceXof !== undefined ? (
        <Body small muted>
          Prix du trajet {formatXof(i.priceXof)} · commission {formatXof(i.commissionXof ?? 0)} · net conducteur {formatXof(i.driverNetXof ?? 0)}
        </Body>
      ) : null}
      {i.reason ? (
        <Body small muted>
          Motif : {i.reason}
        </Body>
      ) : null}
      {i.type === 'PAYMENT' && i.status !== 'FAILED' && i.status !== 'PENDING' ? <ButtonLink href={`/app/recu/${i.paymentId}`} title="Voir le reçu" variant="secondary" /> : null}
    </Card>
  );
}

/** Transactions de l'utilisateur : paiements, remboursements, reversements ; filtres, reçus et export CSV (jumeau de app/transactions.tsx). */
export function Transactions() {
  const [type, setType] = useState<TypeFilter>('ALL');
  const [period, setPeriod] = useState<Period>('90');
  const [status, setStatus] = useState('');
  const [notice, setNotice] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const filters = { type: type === 'ALL' ? undefined : type, status: status || undefined, from: periodStart(period) };
  const query = useQuery({ queryKey: ['transactions', type, period, status], queryFn: () => transactionsHistory({ ...filters, take: 50 }) });

  async function exportCsv() {
    setExporting(true);
    setNotice(null);
    try {
      const csv = await exportTransactionsCsv(filters);
      download('transactions.csv', csv);
      setNotice({ tone: 'good', text: 'Export téléchargé (transactions.csv).' });
    } catch (e) {
      setNotice({ tone: 'bad', text: errorMessage(e) });
    } finally {
      setExporting(false);
    }
  }

  return (
    <Screen>
      <H1>Transactions</H1>
      <Chips options={TYPES} value={type} onChange={setType} label="Type de transaction" />
      <Chips options={PERIODS} value={period} onChange={setPeriod} label="Période" />
      <Chips options={STATUSES} value={status} onChange={setStatus} label="Statut" />
      <Button title="Exporter en CSV" variant="secondary" onClick={() => void exportCsv()} loading={exporting} />
      {notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}
      <QueryView query={query}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty title="Aucune transaction" text="Les paiements, remboursements et reversements apparaissent ici." />
          ) : (
            <section className="ui-screen" aria-label="Transactions">
              <Body muted small>
                {page.total} transaction{page.total > 1 ? 's' : ''}
              </Body>
              {page.items.map((i) => (
                <Line key={`${i.type}-${i.id}`} i={i} />
              ))}
            </section>
          )
        }
      </QueryView>
    </Screen>
  );
}
