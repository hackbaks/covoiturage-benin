import Link from 'next/link';
import { BarChart } from '@/components/BarChart';
import { Card, KeyValue, StatusBadge, Table } from '@/components/ui';
import { AUDIT_ACTION_LABELS, flowBars, payoutCount, payoutTotal, statusBars, summaryCount, type AuditEntry, type FinanceSummary, type LedgerEntry } from '@/lib/finance';
import { FrozenRulesView } from '@/components/Stage8ConfigViews';
import { LEDGER_LABELS, formatDateTime, formatXof, label } from '@/lib/format';

function Stat({ title, value, hint }: { title: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="stat">
      <div className="muted small">{title}</div>
      <div className="value">{value}</div>
      {hint && <div className="muted small">{hint}</div>}
    </div>
  );
}

/** Tableau de bord financier d'une période : montants, prix moyens, répartition des paiements et des reversements. */
export function FinanceSummaryView({ s }: { s: FinanceSummary }) {
  return (
    <>
      <div className="grid">
        <Stat title="Encaissé" value={formatXof(s.collectedXof)} hint="paiements reçus" />
        <Stat title="Commissions" value={formatXof(s.commissionsXof)} hint={`dont pénalités d’annulation : ${formatXof(s.penaltiesXof)}`} />
        <Stat title="Remboursé" value={formatXof(s.refundedXof)} />
        <Stat title="Reversé aux conducteurs" value={formatXof(s.paidOutXof)} hint={`à venir : ${formatXof(payoutTotal(s, 'PENDING'))}`} />
      </div>
      <div className="grid">
        <Stat title="Prix moyen d’un trajet publié" value={formatXof(s.prices.averageTripPriceXof)} hint={`${s.prices.tripsPublished} trajet${s.prices.tripsPublished > 1 ? 's' : ''} publié${s.prices.tripsPublished > 1 ? 's' : ''}`} />
        <Stat title="Prix moyen payé (hors commission)" value={formatXof(s.prices.averagePaidSubtotalXof)} hint="par réservation payée" />
        <Stat title="Paiements en échec" value={summaryCount(s, 'FAILED')} hint="sur la période" />
        <Stat title="Paiements en litige" value={summaryCount(s, 'DISPUTED')} hint="fonds gelés" />
      </div>
      <Card title="Flux d’argent">
        <BarChart title="Flux d’argent de la période (FCFA)" data={flowBars(s)} format={(n) => new Intl.NumberFormat('fr-FR').format(n)} />
      </Card>
      <Card title="Paiements par statut">
        <BarChart title="Nombre de paiements par statut" data={statusBars(s)} />
        <Table head={['Statut', 'Paiements', 'Payé par les passagers', 'Commissions']} empty={s.payments.length === 0}>
          {s.payments.map((p) => (
            <tr key={p.status}>
              <td><StatusBadge status={p.status} /></td>
              <td className="num">{p.count}</td>
              <td className="num">{formatXof(p.passengerPaysXof)}</td>
              <td className="num">{formatXof(p.commissionXof)}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Reversements par statut">
        <Table head={['Statut', 'Reversements', 'Montant']} empty={s.payouts.length === 0}>
          {s.payouts.map((p) => (
            <tr key={p.status}>
              <td><StatusBadge status={p.status} /></td>
              <td className="num">{payoutCount(s, p.status)}</td>
              <td className="num">{formatXof(p.amountXof)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </>
  );
}

const short = (id: string | null) => (id ? `${id.slice(0, 8)}…` : '—');

/** Écritures comptables : les montants sont positifs, le sens est porté par le type. */
export function LedgerTable({ entries }: { entries: LedgerEntry[] }) {
  return (
    <Table head={['Date', 'Type', 'Montant', 'Paiement', 'Utilisateur']} empty={entries.length === 0}>
      {entries.map((e) => (
        <tr key={e.id}>
          <td>{formatDateTime(e.createdAt)}</td>
          <td>{label(LEDGER_LABELS, e.type)}</td>
          <td className="num">{formatXof(e.amountXof)}</td>
          <td className="small">{e.paymentId ? <Link href={`/finance/payments/${e.paymentId}`} prefetch={false}>{short(e.paymentId)}</Link> : '—'}</td>
          <td className="small">{e.userId ? <Link href={`/users/${e.userId}`} prefetch={false}>{short(e.userId)}</Link> : '—'}</td>
        </tr>
      ))}
    </Table>
  );
}

/** Actions financières du journal d'audit. */
export function FinanceAuditTable({ logs }: { logs: AuditEntry[] }) {
  return (
    <Table head={['Date', 'Action', 'Acteur', 'Paiement ou réglage', 'Détail']} empty={logs.length === 0}>
      {logs.map((e) => (
        <tr key={e.id}>
          <td>{formatDateTime(e.createdAt)}</td>
          <td>{AUDIT_ACTION_LABELS[e.action] ?? e.action}</td>
          <td className="small">{e.actorId ? <Link href={`/users/${e.actorId}`} prefetch={false}>{short(e.actorId)}</Link> : 'Système'}</td>
          <td className="small">
            {e.targetType === 'Payment' && e.targetId ? <Link href={`/finance/payments/${e.targetId}`} prefetch={false}>{short(e.targetId)}</Link> : e.targetId ?? '—'}
          </td>
          <td className="small"><code className="wrap">{e.metadata ? JSON.stringify(e.metadata) : '—'}</code></td>
        </tr>
      ))}
    </Table>
  );
}

export interface PaymentDetail {
  id: string;
  status: string;
  method: string | null;
  subtotalXof: number;
  commissionXof: number;
  passengerPaysXof: number;
  driverNetXof: number;
  refundedXof: number;
  payerPhoneMasked?: string | null;
  /** Devise du paiement (colonne `currencyCode`). */
  currencyCode?: string | null;
  /** Règles figées de la réservation : renvoyées seulement si l'API les expose (voir rapport d'étape 8). */
  commissionVersion?: number | null;
  cancellationVersion?: number | null;
  bookingMode?: string | null;
  createdAt: string;
  heldAt: string | null;
  payerId: string;
  driverId: string;
  refunds: { id: string; amountXof: number; status: string; reason: string | null; createdAt: string; processedAt: string | null }[];
  payout: { id: string; amountXof: number; status: string; scheduledFor: string | null; paidAt: string | null } | null;
  booking: { id: string; seats: number; status: string; bookingModeSnapshot?: string | null; commissionVersion?: number | null; cancellationVersion?: number | null; trip: { id: string; originLabel: string; destinationLabel: string; departureAt: string; fareXof: number | null } };
}

export function PaymentDetailView({ p }: { p: PaymentDetail }) {
  const t = p.booking.trip;
  return (
    <>
      <Card title="Paiement">
        <KeyValue
          items={[
            ['Statut', <StatusBadge key="s" status={p.status} />],
            ['Trajet', <Link key="t" href={`/trips/${t.id}`} prefetch={false}>{t.originLabel} → {t.destinationLabel}</Link>],
            ['Départ', formatDateTime(t.departureAt)],
            ['Places', p.booking.seats],
            ['Moyen de paiement', p.method ?? '—'],
            ['Numéro débité (masqué)', p.payerPhoneMasked ?? '—'],
            ['Passager', <Link key="p" href={`/users/${p.payerId}`} prefetch={false}>voir le profil</Link>],
            ['Conducteur', <Link key="d" href={`/users/${p.driverId}`} prefetch={false}>voir le profil</Link>],
            ['Créé le', formatDateTime(p.createdAt)],
            ['Fonds reçus le', formatDateTime(p.heldAt)],
          ]}
        />
      </Card>
      <Card title="Montants">
        <KeyValue
          items={[
            ['Prix du trajet', formatXof(p.subtotalXof)],
            ['Commission', formatXof(p.commissionXof)],
            ['Payé par le passager', formatXof(p.passengerPaysXof)],
            ['Net du conducteur', formatXof(p.driverNetXof)],
            ['Déjà remboursé', formatXof(p.refundedXof)],
            ['Reste remboursable', formatXof(Math.max(p.passengerPaysXof - p.refundedXof, 0))],
          ]}
        />
      </Card>
      <Card title="Règles figées de cette réservation">
        <FrozenRulesView rules={{ currencyCode: p.currencyCode, commissionVersion: p.commissionVersion ?? p.booking.commissionVersion, cancellationVersion: p.cancellationVersion ?? p.booking.cancellationVersion, bookingMode: p.bookingMode ?? p.booking.bookingModeSnapshot }} />
        <p className="muted small">Ces règles sont celles de la version acceptée à la réservation ; une modification ultérieure ne les change pas.</p>
      </Card>
      <Card title="Remboursements">
        <Table head={['Date', 'Montant', 'Statut', 'Motif']} empty={p.refunds.length === 0}>
          {p.refunds.map((r) => (
            <tr key={r.id}>
              <td>{formatDateTime(r.createdAt)}</td>
              <td className="num">{formatXof(r.amountXof)}</td>
              <td><StatusBadge status={r.status} /></td>
              <td>{r.reason ?? '—'}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Reversement au conducteur">
        {p.payout ? (
          <KeyValue
            items={[
              ['Statut', <StatusBadge key="s" status={p.payout.status} />],
              ['Montant', formatXof(p.payout.amountXof)],
              ['Prévu le', formatDateTime(p.payout.scheduledFor)],
              ['Versé le', formatDateTime(p.payout.paidAt)],
            ]}
          />
        ) : (
          <p className="muted">Aucun reversement programmé (le trajet n’est pas terminé ou les fonds ont été remboursés).</p>
        )}
      </Card>
    </>
  );
}
