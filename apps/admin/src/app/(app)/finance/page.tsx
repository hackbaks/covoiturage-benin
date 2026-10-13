import type { Metadata } from 'next';
import { FinanceSummaryView } from '@/components/FinanceViews';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { SubmitButton } from '@/components/SubmitButton';
import { Field, PageHeader, one } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { dayParam, periodQuery, type FinanceSummary } from '@/lib/finance';
import { formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Finance' };

export default async function FinanceDashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const from = dayParam(one(sp.from));
  const to = dayParam(one(sp.to));
  const s = await apiOrThrow<FinanceSummary>(EP.financeSummary, periodQuery(from, to));

  return (
    <>
      <PageHeader title="Finance" subtitle={`Du ${formatDate(s.period.from)} au ${formatDate(s.period.to)} (30 derniers jours par défaut)`} />
      <SectionTabs tabs={FINANCE_TABS} current="/finance" label="Finance" />
      <form className="row card" method="get">
        <Field label="Du"><input type="date" name="from" defaultValue={from} /></Field>
        <Field label="Au"><input type="date" name="to" defaultValue={to} /></Field>
        <SubmitButton variant="primary" pendingText="Calcul…">Afficher la période</SubmitButton>
      </form>
      <FinanceSummaryView s={s} />
    </>
  );
}
