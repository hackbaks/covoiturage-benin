import Link from 'next/link';
import { StatusBadge, Table } from '@/components/ui';
import { INCIDENT_CATEGORY_LABELS, displayName, formatDateTime, label } from '@/lib/format';
import type { Incident, IncidentMessage } from '@/lib/incidents';

export function IncidentTable({ items }: { items: Incident[] }) {
  return (
    <Table head={['Reçu le', 'Catégorie', 'Gravité', 'Statut', 'Signalé par', '']} empty={items.length === 0}>
      {items.map((i) => (
        <tr key={i.id}>
          <td>{formatDateTime(i.createdAt)}</td>
          <td>{label(INCIDENT_CATEGORY_LABELS, i.category)}</td>
          <td><StatusBadge status={i.severity} /></td>
          <td><StatusBadge status={i.status} /></td>
          <td>{i.reporter ? displayName(i.reporter) : '—'}</td>
          <td className="right"><Link className="btn" prefetch={false} href={`/incidents/${i.id}`}>Ouvrir</Link></td>
        </tr>
      ))}
    </Table>
  );
}

/** Fil des messages : un message de l'équipe, une note interne et un message d'utilisateur se distinguent par un libellé, pas seulement par la couleur. */
export function IncidentThread({ messages }: { messages: IncidentMessage[] }) {
  if (messages.length === 0) return <p className="muted">Aucun message.</p>;
  return (
    <ol className="thread" aria-label="Messages de l’incident">
      {messages.map((m) => (
        <li key={m.id} className={`msg${m.fromStaff ? ' staff' : ''}`}>
          <div className="muted small">
            {m.internal ? 'Note interne (invisible des utilisateurs)' : m.fromStaff ? 'Équipe' : 'Utilisateur'} · {formatDateTime(m.createdAt)}
          </div>
          <div>{m.body}</div>
        </li>
      ))}
    </ol>
  );
}
