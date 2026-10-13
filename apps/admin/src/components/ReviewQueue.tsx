import { ConfirmDialog } from '@/components/ConfirmDialog';
import { SubmitButton } from '@/components/SubmitButton';
import { Table } from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { REASON_RULES } from '@/lib/reason';

export interface ReviewRow {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  /** Présents quand la personne évaluée a contesté l'évaluation (contrat supposé : l'API ne les renvoie pas encore). */
  disputedAt?: string | null;
  disputeReason?: string | null;
}

export const isDisputed = (r: ReviewRow): boolean => !!r.disputedAt;

type Act = (formData: FormData) => void | Promise<void>;

export function ReviewQueue({ rows, moderate, remove }: { rows: ReviewRow[]; moderate: Act; remove: Act }) {
  return (
    <Table head={['Date', 'Note', 'Commentaire', 'Contestation', 'Décision']} empty={rows.length === 0}>
      {rows.map((r) => (
        <tr key={r.id}>
          <td>{formatDateTime(r.createdAt)}</td>
          <td>{'★'.repeat(r.rating)}<span className="muted">{'★'.repeat(5 - r.rating)}</span> <span className="muted small">({r.rating}/5)</span></td>
          <td className="wide-cell">{r.comment ?? <span className="muted">Sans commentaire</span>}</td>
          <td className="wide-cell">
            {isDisputed(r) ? <><span className="badge warn">Contestée</span> <span className="small">{r.disputeReason ?? ''}</span></> : <span className="muted">—</span>}
          </td>
          <td>
            <div className="row">
              <form action={moderate}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="approve" value="true" />
                <SubmitButton variant="primary">Conserver</SubmitButton>
              </form>
              <form action={moderate}>
                <input type="hidden" name="id" value={r.id} />
                <input type="hidden" name="approve" value="false" />
                <SubmitButton variant="danger" confirm="Supprimer ce commentaire ? La note chiffrée est conservée.">Refuser le commentaire</SubmitButton>
              </form>
              <ConfirmDialog
                trigger="Supprimer l’évaluation"
                title="Supprimer cette évaluation"
                variant="danger"
                confirmLabel="Supprimer"
                action={remove}
                fields={{ id: r.id }}
                reasonRule={REASON_RULES.review}
                consequence={<p>L’évaluation, sa note et son commentaire disparaissent de la réputation de la personne. Cette suppression est définitive.</p>}
              />
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}
