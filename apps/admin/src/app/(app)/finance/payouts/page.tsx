import type { Metadata } from 'next';
import { LedgerTable } from '@/components/FinanceViews';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, Field, PageHeader, Pager, StatusBadge, Table, intParam } from '@/components/ui';
import { api, apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { PAYOUT_STATUSES, payoutCount, payoutTotal, type FinanceAudit, type FinanceSummary } from '@/lib/finance';
import { formatXof } from '@/lib/format';
import { MAX_PAYOUT_DELAY_HOURS, PAYOUT_DELAY_FIELD } from '@/lib/money';
import { savePayoutSchedule } from '../actions';

export const metadata: Metadata = { title: 'Reversements' };

export default async function Payouts({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 50;
  const [summary, ledger, delay] = await Promise.all([
    apiOrThrow<FinanceSummary>(EP.financeSummary),
    apiOrThrow<FinanceAudit>(EP.financeAudit, { type: 'PAYOUT', take, skip }),
    api<{ delayHours?: number }>(EP.settings),
  ]);
  const currentDelay = typeof (delay.data as Record<string, unknown> | null)?.['payouts.delayHours'] === 'number' ? ((delay.data as Record<string, unknown>)['payouts.delayHours'] as number) : undefined;

  return (
    <>
      <PageHeader title="Reversements" subtitle="Sommes dues aux conducteurs après le trajet, moins la commission" />
      <SectionTabs tabs={FINANCE_TABS} current="/finance/payouts" label="Finance" />
      <Card title="Statuts (30 derniers jours)">
        <Table head={['Statut', 'Reversements', 'Montant']} empty={false}>
          {PAYOUT_STATUSES.map((st) => (
            <tr key={st}>
              <td><StatusBadge status={st} /></td>
              <td className="num">{payoutCount(summary, st)}</td>
              <td className="num">{formatXof(payoutTotal(summary, st))}</td>
            </tr>
          ))}
        </Table>
        <p className="muted small">En attente : programmés, versés après le délai ci-dessous. Gelé : suspendu par un litige. Échoué : abandon après plusieurs tentatives, reprise manuelle.</p>
      </Card>
      <Card title="Calendrier de reversement">
        <p className="muted small">
          Délai entre la fin du trajet et le versement au conducteur{currentDelay !== undefined ? ` (actuellement ${currentDelay} h)` : ''}. 0 : versement dès la fin du trajet.
          S’applique aux trajets terminés après la modification.
        </p>
        <form action={savePayoutSchedule} className="row">
          <Field label={`Délai (heures, 0 à ${MAX_PAYOUT_DELAY_HOURS})`}>
            <input name={PAYOUT_DELAY_FIELD} type="number" min={0} max={MAX_PAYOUT_DELAY_HOURS} step={1} defaultValue={currentDelay} required />
          </Field>
          <SubmitButton variant="primary" confirm="Modifier le calendrier de reversement ? Cette action sera enregistrée dans le journal d’audit.">Enregistrer</SubmitButton>
        </form>
      </Card>
      <Card title="Reversements effectués (écritures)">
        <LedgerTable entries={ledger.ledger} />
        <Pager path="/finance/payouts" query={{}} take={take} skip={skip} count={ledger.ledger.length} />
      </Card>
    </>
  );
}
