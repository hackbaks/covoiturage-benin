import Link from 'next/link';
import type { Metadata } from 'next';
import { FinanceAuditTable, LedgerTable } from '@/components/FinanceViews';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, Field, PageHeader, Pager, intParam, one, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { dayParam, LEDGER_TYPES, type FinanceAudit } from '@/lib/finance';
import { isUuid } from '@/lib/file-proxy';
import { LEDGER_LABELS } from '@/lib/format';
import { periodQuery } from '@/lib/finance';

export const metadata: Metadata = { title: 'Journal comptable' };

export default async function FinanceAuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const type = oneOf(sp.type, LEDGER_TYPES);
  const paymentId = isUuid(one(sp.paymentId)) ? one(sp.paymentId) : undefined;
  const userId = isUuid(one(sp.userId)) ? one(sp.userId) : undefined;
  const from = dayParam(one(sp.from));
  const to = dayParam(one(sp.to));
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 50;
  const a = await apiOrThrow<FinanceAudit>(EP.financeAudit, { type, paymentId, userId, ...periodQuery(from, to), take, skip });
  const csv = new URLSearchParams(Object.entries({ type, paymentId, userId, from, to }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageHeader title="Journal comptable" subtitle={`${a.ledgerTotal} écriture${a.ledgerTotal > 1 ? 's' : ''} · la consultation de ce journal est elle-même enregistrée`}>
        <a className="btn" href={`/api/finance/audit.csv${csv ? `?${csv}` : ''}`}>Exporter (.csv)</a>
      </PageHeader>
      <SectionTabs tabs={FINANCE_TABS} current="/finance/audit" label="Finance" />
      <form className="row card" method="get">
        <Field label="Type">
          <select name="type" defaultValue={type ?? ''}>
            <option value="">Tous</option>
            {LEDGER_TYPES.map((t) => <option key={t} value={t}>{LEDGER_LABELS[t]}</option>)}
          </select>
        </Field>
        <Field label="Paiement (identifiant)"><input name="paymentId" defaultValue={paymentId} placeholder="UUID" /></Field>
        <Field label="Utilisateur (identifiant)"><input name="userId" defaultValue={userId} placeholder="UUID" /></Field>
        <Field label="Du"><input type="date" name="from" defaultValue={from} /></Field>
        <Field label="Au"><input type="date" name="to" defaultValue={to} /></Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
        <Link className="btn" href="/finance/audit" prefetch={false}>Réinitialiser</Link>
      </form>
      <Card title="Écritures comptables">
        <LedgerTable entries={a.ledger} />
        <Pager path="/finance/audit" query={{ type, paymentId, userId, from, to }} take={take} skip={skip} count={a.ledger.length} />
      </Card>
      <Card title="Actions financières des administrateurs">
        <FinanceAuditTable logs={a.auditLogs} />
      </Card>
    </>
  );
}
