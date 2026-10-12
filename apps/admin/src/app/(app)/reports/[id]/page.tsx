import Link from 'next/link';
import type { Metadata } from 'next';
import { Card, Field, KeyValue, PageHeader, StatusBadge } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDateTime, label, REASON_LABELS } from '@/lib/format';
import { resolveReport } from '../actions';

export const metadata: Metadata = { title: 'Signalement' };

interface Detail {
  id: string;
  reason: string;
  details: string | null;
  status: string;
  resolution: string | null;
  createdAt: string;
  handledAt: string | null;
  tripId: string | null;
  author: { id: string; firstName: string | null };
  target: { id: string; firstName: string | null; status: string } | null;
  message: { body: string; createdAt: string } | null;
  otherReportsAgainstTarget: number;
}

export default async function ReportDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await apiOrThrow<Detail>(`/admin/reports/${id}`);
  const closed = r.status === 'RESOLVED' || r.status === 'DISMISSED';

  return (
    <>
      <PageHeader title={`Signalement : ${label(REASON_LABELS, r.reason)}`} subtitle={formatDateTime(r.createdAt)}>
        <Link className="btn" prefetch={false} href="/reports">← Retour à la liste</Link>
      </PageHeader>

      <Card title="Contexte">
        <KeyValue
          items={[
            ['Statut', <StatusBadge key="s" status={r.status} />],
            ['Signalé par', <Link key="a" href={`/users/${r.author.id}`} prefetch={false}>{displayName(r.author)}</Link>],
            ['Personne visée', r.target ? <Link key="t" href={`/users/${r.target.id}`} prefetch={false}>{displayName(r.target)}</Link> : '—'],
            ['Autres signalements contre cette personne', r.otherReportsAgainstTarget],
            ['Trajet', r.tripId ? <Link key="tr" href={`/trips/${r.tripId}`} prefetch={false}>voir le trajet</Link> : '—'],
          ]}
        />
        {r.details && (
          <blockquote style={{ margin: '1rem 0 0', paddingLeft: '1rem', borderLeft: '3px solid var(--border)' }}>{r.details}</blockquote>
        )}
        {r.message && (
          <div style={{ marginTop: '1rem' }}>
            <div className="muted small">Message signalé ({formatDateTime(r.message.createdAt)})</div>
            <blockquote style={{ margin: '.25rem 0 0', paddingLeft: '1rem', borderLeft: '3px solid var(--danger)' }}>{r.message.body}</blockquote>
          </div>
        )}
      </Card>

      {closed ? (
        <Card title="Décision">
          <p>{r.resolution ?? '—'}</p>
          <p className="muted small">Traité le {formatDateTime(r.handledAt)}</p>
        </Card>
      ) : (
        <Card title="Traitement">
          <form action={resolveReport} className="stack">
            <input type="hidden" name="id" value={r.id} />
            <Field label="Décision">
              <select name="status" defaultValue="RESOLVED">
                <option value="IN_REVIEW">Prendre en charge (en cours d’examen)</option>
                <option value="RESOLVED">Traité : le signalement est fondé</option>
                <option value="DISMISSED">Classé : le signalement n’est pas fondé</option>
              </select>
            </Field>
            <Field label="Décision motivée (obligatoire pour clore)">
              <textarea name="resolution" maxLength={1000} />
            </Field>
            {r.target && r.target.status !== 'SUSPENDED' && (
              <label className="inline">
                <input type="checkbox" name="suspendTarget" /> Suspendre immédiatement {displayName(r.target)} (annule ses trajets et réservations à venir)
              </label>
            )}
            <div><SubmitButton variant="primary" confirm="Enregistrer cette décision ?">Enregistrer</SubmitButton></div>
          </form>
        </Card>
      )}
    </>
  );
}
