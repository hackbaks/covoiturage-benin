import Link from 'next/link';
import type { Metadata } from 'next';
import { Field, PageHeader, StatusBadge, Table, oneOf } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { FLAG_LABELS, label } from '@/lib/format';
import { resolveFlag } from './actions';

export const metadata: Metadata = { title: 'Comportements inhabituels' };

interface Flag {
  id: string;
  userId: string;
  kind: string;
  day: string;
  status: string;
  note: string | null;
  details: Record<string, number>;
}

const DETAIL_LABELS: Record<string, string> = {
  passengers24h: 'Passagers (24 h)', trips7d: 'Trajets (7 j)', rate: "Taux d'annulation", bookings30d: 'Réservations (30 j)',
  reporters30d: 'Personnes ayant signalé (30 j)', threshold: 'Seuil',
};

function summary(d: Record<string, number>) {
  return Object.entries(d).map(([k, v]) => `${DETAIL_LABELS[k] ?? k} : ${k === 'rate' || (k === 'threshold' && v < 1) ? `${Math.round(v * 100)} %` : v}`).join(' · ');
}

export default async function Abuse({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).status;
  const status = raw === '' ? '' : (oneOf(raw, ['OPEN', 'ACTIONED', 'DISMISSED'] as const) ?? 'OPEN');
  const flags = await apiOrThrow<Flag[]>('/admin/abuse-flags', { status: status || undefined });

  return (
    <>
      <PageHeader title="Comportements inhabituels" subtitle="Détection automatique : un signal n’est jamais une sanction" />
      <p className="muted">
        Ces alertes signalent un usage qui pourrait s’éloigner du partage de frais (volume de passagers, trajets en nombre, annulations,
        signalements multiples). Examinez la situation avant toute mesure. Les seuils se règlent dans « Paramètres ».
      </p>
      <nav className="row" aria-label="Filtrer" style={{ margin: '1rem 0' }}>
        {[['OPEN', 'À examiner'], ['ACTIONED', 'Sanctionnés'], ['DISMISSED', 'Classés'], ['', 'Tous']].map(([s, text]) => (
          <Link key={text} className={`btn${s === status ? ' primary' : ''}`} prefetch={false} href={`/abuse?status=${s}`}>{text}</Link>
        ))}
      </nav>
      <Table head={['Constat', 'Jour', 'Détail', 'Statut', 'Décision']} empty={flags.length === 0}>
        {flags.map((f) => (
          <tr key={f.id}>
            <td>
              <strong>{label(FLAG_LABELS, f.kind)}</strong>
              <div><Link href={`/users/${f.userId}`} prefetch={false}>Voir l’utilisateur</Link></div>
            </td>
            <td>{f.day}</td>
            <td className="small">{summary(f.details)}</td>
            <td><StatusBadge status={f.status} /> {f.note && <div className="muted small">{f.note}</div>}</td>
            <td>
              {f.status === 'OPEN' ? (
                <form action={resolveFlag} className="stack">
                  <input type="hidden" name="id" value={f.id} />
                  <Field label="Décision">
                    <select name="status" defaultValue="DISMISSED">
                      <option value="DISMISSED">Classer (rien à signaler)</option>
                      <option value="ACTIONED">Mesure prise</option>
                    </select>
                  </Field>
                  <input name="note" placeholder="Note" maxLength={500} aria-label="Note" />
                  <SubmitButton>Enregistrer</SubmitButton>
                </form>
              ) : '—'}
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
