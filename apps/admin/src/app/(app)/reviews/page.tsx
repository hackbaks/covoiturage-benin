import type { Metadata } from 'next';
import { PageHeader, Table } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { moderateReview } from './actions';

export const metadata: Metadata = { title: 'Avis à modérer' };

interface Row {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export default async function Reviews() {
  const rows = await apiOrThrow<Row[]>('/admin/reviews/pending');

  return (
    <>
      <PageHeader title="Avis à modérer" subtitle="Un commentaire n’est visible qu’une fois approuvé. Refuser le supprime ; la note chiffrée est conservée." />
      <Table head={['Date', 'Note', 'Commentaire', 'Décision']} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{formatDateTime(r.createdAt)}</td>
            <td>{'★'.repeat(r.rating)}<span className="muted">{'★'.repeat(5 - r.rating)}</span> <span className="muted small">({r.rating}/5)</span></td>
            <td style={{ maxWidth: 420 }}>{r.comment}</td>
            <td>
              <div className="row">
                <form action={moderateReview}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="approve" value="true" />
                  <SubmitButton variant="primary">Approuver</SubmitButton>
                </form>
                <form action={moderateReview}>
                  <input type="hidden" name="id" value={r.id} />
                  <input type="hidden" name="approve" value="false" />
                  <SubmitButton variant="danger" confirm="Supprimer ce commentaire ?">Refuser</SubmitButton>
                </form>
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
