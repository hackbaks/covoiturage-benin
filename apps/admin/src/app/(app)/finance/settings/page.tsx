import type { Metadata } from 'next';
import { CancellationForm, CommissionForm } from '@/components/PolicyForms';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import Link from 'next/link';
import { Card, PageHeader } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import type { CancellationPolicy, CommissionPolicy } from '@/lib/money';
import { saveCancellation, saveCommission } from '../actions';

export const metadata: Metadata = { title: 'Commission et annulation' };

export default async function FinanceSettings() {
  const [config, cancellation] = await Promise.all([
    apiOrThrow<{ commission: CommissionPolicy; version?: number; paymentsEnabled: boolean }>(EP.commissionConfig),
    apiOrThrow<CancellationPolicy & { version?: number }>(EP.cancellationPolicy),
  ]);

  return (
    <>
      <PageHeader title="Commission et politique d’annulation" subtitle="Chaque modification est enregistrée dans le journal d’audit (valeur avant / après)" />
      <SectionTabs tabs={FINANCE_TABS} current="/finance/settings" label="Finance" />
      {!config.paymentsEnabled && <p className="notice" role="note">Le paiement intégré est désactivé sur ce serveur : ces réglages ne s’appliqueront qu’à son activation.</p>}
      <p className="muted">Chaque enregistrement publie une <strong>nouvelle version</strong> : les réservations existantes gardent les règles qu’elles ont acceptées.</p>
      <Card title={`Commission de la plateforme${config.version ? ` · version ${config.version} en vigueur` : ''}`}>
        <CommissionForm initial={config.commission} action={saveCommission} />
        <p><Link href="/finance/commission/versions" prefetch={false}>Voir l’historique des versions</Link></p>
      </Card>
      <Card title={`Politique d’annulation (paliers)${cancellation.version ? ` · version ${cancellation.version} en vigueur` : ''}`}>
        <CancellationForm initial={cancellation} action={saveCancellation} />
        <p><Link href="/finance/annulation/versions" prefetch={false}>Voir l’historique des versions</Link></p>
      </Card>
    </>
  );
}
