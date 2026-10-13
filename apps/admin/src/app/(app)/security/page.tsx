import Link from 'next/link';
import type { Metadata } from 'next';
import { SecurityCards } from '@/components/OpsViews';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import type { FinanceSummary } from '@/lib/finance';
import { securityCards, securityFromFinance } from '@/lib/ops';

export const metadata: Metadata = { title: 'Sécurité des transactions' };

export default async function Security() {
  const summary = await api<unknown>(EP.securitySummary);
  let cards = summary.ok ? securityCards(summary.data) : [];
  let fallback = false;
  if (cards.length === 0) {
    // Résumé de sécurité indisponible : repli sur le résumé financier (réservé à la finance).
    const fin = await api<FinanceSummary>(EP.financeSummary);
    if (fin.ok && fin.data) {
      cards = securityFromFinance(fin.data);
      fallback = true;
    }
  }

  return (
    <>
      <PageHeader title="Sécurité des transactions" subtitle="Anomalies de paiement, reversements bloqués et litiges ouverts">
        <Link className="btn" prefetch={false} href="/audit">Journal d’audit →</Link>
      </PageHeader>
      {fallback && <p className="notice" role="note">Résumé de sécurité indisponible : indicateurs déduits des 30 derniers jours de la finance.</p>}
      {!summary.ok && !fallback && <p className="muted">{summary.error}</p>}
      <SecurityCards cards={cards} />
      <Card title="Que faire d’une alerte ?">
        <ul>
          <li>Paiement en échec : le passager peut relancer ; vérifiez le prestataire si les échecs se répètent.</li>
          <li>Reversement bloqué ou gelé : ouvrez le litige, décidez (levée ou remboursement), la décision est journalisée.</li>
          <li>Doute sur une fraude : escaladez depuis l’incident correspondant.</li>
        </ul>
      </Card>
    </>
  );
}
