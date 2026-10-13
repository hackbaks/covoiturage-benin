import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PaymentDetailView, type PaymentDetail } from '@/components/FinanceViews';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { Card, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { availableActions } from '@/lib/finance';
import { formatXof } from '@/lib/format';
import { REASON_RULES } from '@/lib/reason';
import { freezePayout, refundPayment, releaseDispute } from '../../actions';

export const metadata: Metadata = { title: 'Paiement' };

export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const r = await api<PaymentDetail>(EP.payment(id));
  if (r.status === 404) notFound();
  if (!r.ok || !r.data) throw new Error(r.error ?? 'Erreur');
  const p = r.data;
  const can = availableActions(p);
  const remaining = Math.max(p.passengerPaysXof - p.refundedXof, 0);

  return (
    <>
      <PageHeader title="Paiement" subtitle={id}>
        <Link className="btn" prefetch={false} href="/finance/payments">← Retour aux paiements</Link>
      </PageHeader>
      <SectionTabs tabs={FINANCE_TABS} current="/finance/payments" label="Finance" />
      <PaymentDetailView p={p} />
      <Card title="Actions financières">
        {!can.refund && !can.freeze && !can.release && <p className="muted">Aucune action possible dans l’état actuel de ce paiement.</p>}
        <div className="row">
          {can.refund && (
            <ConfirmDialog
              trigger="Rembourser"
              title="Remboursement manuel"
              variant="danger"
              confirmLabel="Rembourser"
              action={refundPayment}
              fields={{ id }}
              reasonRule={REASON_RULES.refund}
              consequence={<p>Le passager sera remboursé sur son moyen de paiement (reste remboursable : {formatXof(remaining)}). Le reversement lié sera annulé en conséquence.</p>}
            >
              <label>
                Montant à rembourser (FCFA, laissez vide pour tout le reste)
                <input name="amountXof" type="number" min={1} max={remaining} step={1} inputMode="numeric" />
              </label>
            </ConfirmDialog>
          )}
          {can.freeze && (
            <ConfirmDialog
              trigger="Geler (litige)"
              title="Geler les fonds ou le reversement"
              variant="danger"
              confirmLabel="Geler"
              action={freezePayout}
              fields={{ paymentId: id }}
              consequence={<p>Les fonds restent en séquestre, ou le reversement programmé est suspendu, jusqu’à décision. Le conducteur est prévenu.</p>}
            />
          )}
          {can.release && (
            <ConfirmDialog
              trigger="Lever le litige"
              title="Lever le litige en faveur du conducteur"
              confirmLabel="Lever le litige"
              action={releaseDispute}
              fields={{ paymentId: id }}
              reasonRequired={false}
              consequence={<p>Les fonds sont libérés pour le conducteur (trajet terminé) ou replacés en séquestre, et le reversement gelé redevient exécutable.</p>}
            />
          )}
        </div>
      </Card>
    </>
  );
}
