import Link from 'next/link';
import type { Metadata } from 'next';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, Field, PageHeader, Table } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { disputesFromAudit, type DisputeRow, type FinanceAudit } from '@/lib/finance';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: 'Litiges' };

function DisputeTable({ rows, closed }: { rows: DisputeRow[]; closed?: boolean }) {
  return (
    <Table head={closed ? ['Ouvert le', 'Clos le', 'Motif', 'Paiement'] : ['Ouvert le', 'Motif', 'Paiement']} empty={rows.length === 0}>
      {rows.map((r) => (
        <tr key={r.paymentId}>
          <td>{formatDateTime(r.openedAt)}</td>
          {closed && <td>{formatDateTime(r.closedAt)}</td>}
          <td>{r.reason ?? '—'}</td>
          <td className="right"><Link className="btn" prefetch={false} href={`/finance/payments/${r.paymentId}`}>Traiter</Link></td>
        </tr>
      ))}
    </Table>
  );
}

export default async function Disputes() {
  // L'API n'a pas de liste de litiges : on les reconstitue depuis le journal financier (gel puis levée).
  const audit = await apiOrThrow<FinanceAudit>(EP.financeAudit, { take: 200 });
  const { open, closed } = disputesFromAudit(audit.auditLogs.filter((e) => e.action === 'FINANCE_PAYOUT_FROZEN' || e.action === 'FINANCE_DISPUTE_RELEASED'));

  return (
    <>
      <PageHeader title="Litiges financiers" subtitle="Fonds ou reversements gelés en attente d’une décision" />
      <SectionTabs tabs={FINANCE_TABS} current="/finance/disputes" label="Finance" />
      <Card title="Litiges ouverts">
        <DisputeTable rows={open} />
        <p className="muted small">Liste établie sur les 200 dernières actions financières. Pour geler un paiement : ouvrez-le, puis « Geler (litige) » avec un motif.</p>
      </Card>
      <Card title="Ouvrir un litige sur un paiement">
        <form action="/finance/payments" method="get" className="row">
          <Field label="Identifiant du paiement"><input name="id" placeholder="UUID" required /></Field>
          <SubmitButton variant="primary" pendingText="Ouverture…">Ouvrir le paiement</SubmitButton>
        </form>
      </Card>
      <Card title="Litiges clos récemment">
        <DisputeTable rows={closed} closed />
      </Card>
    </>
  );
}
