import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Share, View } from 'react-native';
import { apiErrorMessage, exportTransactionsCsv, transactionsHistory } from '../src/api';
import type { HistoryItem, TransactionType } from '../src/api/types';
import { formatDateTime } from '../src/lib/datetime';
import { formatXof } from '../src/lib/format';
import { PAYMENT_STATUS_LABELS, paymentTone, TRANSACTION_TYPE_LABELS } from '../src/lib/labels';
import { Badge, Banner, Body, Button, Card, Chips, Empty, H1, Row, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';

type TypeFilter = TransactionType | 'ALL';
type Period = '30' | '90' | 'ALL';

export function periodStart(period: Period, now: Date = new Date()): Date | undefined {
  return period === 'ALL' ? undefined : new Date(now.getTime() - Number(period) * 86_400_000);
}

const TYPES: { value: TypeFilter; label: string }[] = [{ value: 'ALL', label: 'Tout' }, { value: 'PAYMENT', label: 'Paiements' }, { value: 'REFUND', label: 'Remboursements' }, { value: 'PAYOUT', label: 'Reversements' }];
const PERIODS: { value: Period; label: string }[] = [{ value: '30', label: '30 jours' }, { value: '90', label: '90 jours' }, { value: 'ALL', label: 'Tout' }];
const STATUSES = [{ value: '', label: 'Tous' }, { value: 'HELD', label: 'Reçus' }, { value: 'REFUNDED', label: 'Remboursés' }, { value: 'FAILED', label: 'Échoués' }];

function Line({ i }: { i: HistoryItem }) {
  return (
    <Card accessibilityLabel={`${TRANSACTION_TYPE_LABELS[i.type]} ${formatXof(i.amountXof)}`}>
      <Row wrap>
        <Badge text={TRANSACTION_TYPE_LABELS[i.type]} tone="neutral" />
        <Badge text={PAYMENT_STATUS_LABELS[i.status] ?? i.status} tone={paymentTone(i.status)} />
      </Row>
      <Body style={{ fontWeight: '700' }}>{i.type === 'REFUND' ? '+ ' : i.type === 'PAYMENT' ? '− ' : '+ '}{formatXof(i.amountXof)}</Body>
      <Body muted>{i.route}</Body>
      <Body muted small>{formatDateTime(i.at)}</Body>
      {i.type === 'PAYMENT' && i.priceXof !== undefined && <Body small muted>Prix du trajet {formatXof(i.priceXof)} · commission {formatXof(i.commissionXof ?? 0)} · net conducteur {formatXof(i.driverNetXof ?? 0)}</Body>}
      {i.reason && <Body small muted>Motif : {i.reason}</Body>}
      {i.type === 'PAYMENT' && i.status !== 'FAILED' && i.status !== 'PENDING' && (
        <Button title="Voir le reçu" variant="secondary" onPress={() => router.push({ pathname: '/receipt/[paymentId]', params: { paymentId: i.paymentId } })} />
      )}
    </Card>
  );
}

/** Transactions de l'utilisateur : paiements, remboursements, reversements ; filtres, reçus et export CSV (partage). */
export default function Transactions() {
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
      await Share.share({ title: 'transactions.csv', message: csv });
    } catch (e) {
      setNotice({ tone: 'bad', text: apiErrorMessage(e) });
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
      <Button title="Exporter en CSV" variant="secondary" onPress={exportCsv} loading={exporting} />
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      <QueryView query={query}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty title="Aucune transaction" text="Les paiements, remboursements et reversements apparaissent ici." />
          ) : (
            <View style={{ gap: 12 }}>
              <Body muted small>{page.total} transaction{page.total > 1 ? 's' : ''}</Body>
              {page.items.map((i) => <Line key={`${i.type}-${i.id}`} i={i} />)}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
