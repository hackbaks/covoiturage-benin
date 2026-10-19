import { StatusBadge, Table } from '@/components/ui';
import { DOCUMENT_LABELS, formatDate, label } from '@/lib/format';

export interface DriverDocument {
  id: string;
  type: string;
  status: string;
  expiresAt: string | null;
  reviewNote: string | null;
  createdAt: string;
}

/**
 * Pièces du dossier conducteur. Aucun lien signé n'est présent dans le rendu : l'ouverture passe par le relais
 * same-origin (consultation journalisée par l'API), réservé aux rôles VERIFICATION et SUPER_ADMIN.
 */
export function DriverDocuments({ driverId, documents, canOpen, now = new Date() }: { driverId: string; documents: DriverDocument[]; canOpen: boolean; now?: Date }) {
  const expired = (iso: string | null) => !!iso && new Date(iso) < now;
  return (
    <Table head={['Pièce', 'Statut', 'Expire le', 'Déposée le', 'Note', '']} empty={documents.length === 0}>
      {documents.map((doc) => (
        <tr key={doc.id}>
          <td>{label(DOCUMENT_LABELS, doc.type)}</td>
          <td><StatusBadge status={doc.status} /></td>
          <td>
            {formatDate(doc.expiresAt)} {expired(doc.expiresAt) && <span className="badge bad">Expirée</span>}
          </td>
          <td>{formatDate(doc.createdAt)}</td>
          <td>{doc.reviewNote ?? '—'}</td>
          <td className="right">
            {canOpen ? (
              <a className="btn" href={`/api/files/driver/${driverId}/${doc.id}`} target="_blank" rel="noopener noreferrer">Ouvrir</a>
            ) : (
              <span className="muted small">Réservé à la vérification</span>
            )}
          </td>
        </tr>
      ))}
    </Table>
  );
}
