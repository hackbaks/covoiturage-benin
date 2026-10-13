import Link from 'next/link';
import { StatusBadge, Table } from '@/components/ui';
import { maskPhone } from '@/lib/phone';
import { DOCUMENT_LABELS, displayName, formatDate, label } from '@/lib/format';

export interface IdentityRow {
  id: string;
  userId: string;
  documentType: string;
  createdAt: string;
  user: { firstName: string | null; lastName: string | null; phone: string };
}

/** Jours d'attente d'un dossier (jamais négatif). */
export function waitingDays(createdAt: string, now: Date = new Date()): number {
  const t = Date.parse(createdAt);
  return Number.isNaN(t) ? 0 : Math.max(Math.floor((now.getTime() - t) / 86_400_000), 0);
}

/** File des dossiers d'identité : les plus anciens d'abord, numéros masqués. */
export function IdentityQueue({ rows, now }: { rows: IdentityRow[]; now?: Date }) {
  return (
    <Table head={['Personne', 'Téléphone', 'Pièce', 'Déposé le', 'Attente', '']} empty={rows.length === 0}>
      {rows.map((r) => {
        const days = waitingDays(r.createdAt, now);
        return (
          <tr key={r.id}>
            <td>{displayName(r.user)}</td>
            <td className="small">{maskPhone(r.user.phone)}</td>
            <td>{label(DOCUMENT_LABELS, r.documentType)}</td>
            <td>{formatDate(r.createdAt)}</td>
            <td>{days} j {days >= 3 && <span className="badge warn">À traiter</span>}</td>
            <td className="right"><Link className="btn" prefetch={false} href={`/identity/${r.id}`}>Examiner</Link></td>
          </tr>
        );
      })}
    </Table>
  );
}

export interface VehicleRow {
  id: string;
  brand: string;
  model: string;
  color: string;
  plate: string;
  seats?: number;
  createdAt: string;
  verification?: string;
  rejectionReason?: string | null;
  owner: { firstName: string | null; lastName: string | null; phone: string };
  photos?: { id: string }[];
}

export function VehicleQueue({ rows, now }: { rows: VehicleRow[]; now?: Date }) {
  return (
    <Table head={['Véhicule', 'Plaque', 'Propriétaire', 'Photos', 'Statut', 'Attente', '']} empty={rows.length === 0}>
      {rows.map((v) => (
        <tr key={v.id}>
          <td>{v.brand} {v.model} <span className="muted">{v.color}</span></td>
          <td>{v.plate}</td>
          <td>{displayName(v.owner)} <span className="muted small">{maskPhone(v.owner.phone)}</span></td>
          <td>{v.photos?.length ?? 0}</td>
          <td><StatusBadge status={v.verification ?? 'PENDING'} /></td>
          <td>{waitingDays(v.createdAt, now)} j</td>
          <td className="right"><Link className="btn" prefetch={false} href={`/vehicles/${v.id}`}>Examiner</Link></td>
        </tr>
      ))}
    </Table>
  );
}
