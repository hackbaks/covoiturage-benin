import type { Metadata } from 'next';
import { CancellationForm, CommissionForm } from '@/components/PolicyForms';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { Card, PageHeader } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import type { CancellationPolicy, CommissionPolicy } from '@/lib/money';
import { saveCancellation, saveCommission } from '../actions';

export const metadata: Metadata = { title: 'Commission et annulation' };

export default async function FinanceSettings() {
  const [config, cancellation] = await Promise.all([
    apiOrThrow<{ commission: CommissionPolicy; paymentsEnabled: boolean }>(EP.commissionConfig),
    apiOrThrow<CancellationPolicy>(EP.cancellationPolicy),
  ]);

  return (
    <>
      <PageHeader title="Commission et politique d’annulation" subtitle="Chaque modification est enregistrée dans le journal d’audit (valeur avant / après)" />
      <SectionTabs tabs={FINANCE_TABS} current="/finance/settings" label="Finance" />
      {!config.paymentsEnabled && <p className="notice" role="note">Le paiement intégré est désactivé sur ce serveur : ces réglages ne s’appliqueront qu’à son activation.</p>}
      <Card title="Commission de la plateforme">
        <CommissionForm initial={config.commission} action={saveCommission} />
      </Card>
      <Card title="Politique d’annulation (paliers)">
        <CancellationForm initial={cancellation} action={saveCancellation} />
      </Card>
    </>
  );
}
