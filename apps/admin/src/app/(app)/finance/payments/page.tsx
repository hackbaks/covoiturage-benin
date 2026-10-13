import Link from 'next/link';
import type { Metadata } from 'next';
import { LedgerTable } from '@/components/FinanceViews';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, Field, PageHeader, Pager, intParam, one, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { redirectIfPaymentId } from '@/lib/payment-lookup';
import { EP } from '@/lib/endpoints';
import { dayParam, periodQuery, type FinanceAudit } from '@/lib/finance';
import { LEDGER_LABELS } from '@/lib/format';

export const metadata: Metadata = { title: 'Paiements' };

const TYPES = ['PAYMENT', 'COMMISSION', 'REFUND', 'PENALTY', 'PAYOUT'] as const;

export default async function Payments({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  redirectIfPaymentId(one(sp.id));
  const type = oneOf(sp.type, TYPES);
  const from = dayParam(one(sp.from));
  const to = dayParam(one(sp.to));
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 50;
  // Pas de liste de paiements côté API : les écritures comptables (une par mouvement) servent de liste, chacune renvoie au paiement.
  const audit = await apiOrThrow<FinanceAudit>(EP.financeAudit, { type, ...periodQuery(from, to), take, skip });

  return (
    <>
      <PageHeader title="Paiements" subtitle="Écritures par paiement ; ouvrez un paiement pour le rembourser ou geler les fonds" />
      <SectionTabs tabs={FINANCE_TABS} current="/finance/payments" label="Finance" />
      <Card title="Ouvrir un paiement">
        <form method="get" className="row">
          <Field label="Identifiant du paiement"><input name="id" placeholder="UUID" pattern="[0-9a-fA-F-]{36}" required /></Field>
          <SubmitButton variant="primary" pendingText="Ouverture…">Ouvrir</SubmitButton>
        </form>
      </Card>
      <form className="row card" method="get">
        <Field label="Type d’écriture">
          <select name="type" defaultValue={type ?? ''}>
            <option value="">Tous</option>
            {TYPES.map((t) => <option key={t} value={t}>{LEDGER_LABELS[t]}</option>)}
          </select>
        </Field>
        <Field label="Du"><input type="date" name="from" defaultValue={from} /></Field>
        <Field label="Au"><input type="date" name="to" defaultValue={to} /></Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
        <Link className="btn" href="/finance/payments" prefetch={false}>Réinitialiser</Link>
      </form>
      <LedgerTable entries={audit.ledger} />
      <Pager path="/finance/payments" query={{ type, from, to }} take={take} skip={skip} count={audit.ledger.length} />
    </>
  );
}
