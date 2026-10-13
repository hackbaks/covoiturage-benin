import Link from 'next/link';
import { StatusBadge, Table } from '@/components/ui';
import { displayName, formatDateTime, formatRate, formatXof, CHANNEL_LABELS, label } from '@/lib/format';
import {
  REPLACEMENT_CAUSE_LABELS, REPLACEMENT_STATUS_LABELS, failureRate,
  type ChannelStat, type Replacement, type ReplacementSummary, type SecurityCard,
} from '@/lib/ops';

export function StatTile({ title, value, hint, href, alert }: { title: string; value: React.ReactNode; hint?: string; href?: string; alert?: boolean }) {
  const body = (
    <>
      <div className="muted small">{title}</div>
      <div className="value">{value}</div>
      {hint && <div className="muted small">{hint}</div>}
    </>
  );
  return <div className={`stat${alert ? ' alert' : ''}`}>{href ? <Link href={href} prefetch={false}>{body}</Link> : body}</div>;
}

export function SecurityCards({ cards }: { cards: SecurityCard[] }) {
  if (cards.length === 0) return <p className="muted">Aucun indicateur disponible.</p>;
  return (
    <div className="grid">
      {cards.map((c) => <StatTile key={c.key} title={c.title} value={c.value} hint={c.hint} href={c.href} alert={c.alert} />)}
    </div>
  );
}

export function ReplacementSummaryView({ s }: { s: ReplacementSummary }) {
  return (
    <div className="grid">
      <StatTile title="Annulations suivies" value={s.total} />
      <StatTile title="Recherche en cours" value={s.searching} />
      <StatTile title="Propositions envoyées" value={s.offered} />
      <StatTile title="Réservations transférées" value={s.transferred} />
      <StatTile title="Remboursements automatiques" value={s.refunded} hint={formatXof(s.refundedXof)} />
    </div>
  );
}

export function ReplacementTable({ items }: { items: Replacement[] }) {
  return (
    <Table head={['Date', 'Trajet annulé', 'Cause', 'Passager', 'Offres', 'Issue', '']} empty={items.length === 0}>
      {items.map((r) => (
        <tr key={r.id}>
          <td>{formatDateTime(r.createdAt)}</td>
          <td>{r.route ?? '—'}{r.departureAt && <div className="muted small">{formatDateTime(r.departureAt)}</div>}</td>
          <td>{label(REPLACEMENT_CAUSE_LABELS, r.cause)}</td>
          <td>{r.passenger ? displayName(r.passenger) : '—'}</td>
          <td className="num">{r.offers?.length ?? 0}{r.offers && r.offers.some((o) => o.status === 'ACCEPTED') && <span className="badge ok"> acceptée</span>}</td>
          <td>
            <StatusBadge status={r.status} />
            {!['OFFERED', 'SEARCHING', 'TRANSFERRED', 'REFUNDED', 'EXPIRED'].includes(r.status) ? null : <div className="muted small">{REPLACEMENT_STATUS_LABELS[r.status]}</div>}
            {r.status === 'REFUNDED' && r.refundXof ? <div className="small">{formatXof(r.refundXof)}</div> : null}
          </td>
          <td className="right">{r.tripId ? <Link className="btn" prefetch={false} href={`/trips/${r.tripId}`}>Trajet</Link> : null}</td>
        </tr>
      ))}
    </Table>
  );
}

export function ChannelStatsTable({ title, rows, labels = CHANNEL_LABELS }: { title: string; rows: ChannelStat[]; labels?: Record<string, string> }) {
  return (
    <Table head={[title, 'Envoyées', 'En file', 'Échecs', 'Taux d’échec']} empty={rows.length === 0}>
      {rows.map((r) => (
        <tr key={r.key}>
          <td>{labels[r.key] ?? r.key}</td>
          <td className="num">{r.sent}</td>
          <td className="num">{r.queued}</td>
          <td className="num">{r.failed}</td>
          <td className="num">{formatRate(failureRate(r))}</td>
        </tr>
      ))}
    </Table>
  );
}
