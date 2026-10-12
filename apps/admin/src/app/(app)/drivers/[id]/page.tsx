import Link from 'next/link';
import type { Metadata } from 'next';
import { Card, Field, KeyValue, PageHeader, StatusBadge, Table } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { DOCUMENT_LABELS, displayName, formatDate, formatDateTime, label } from '@/lib/format';
import { reviewDriver, suspendDriver } from '../actions';

export const metadata: Metadata = { title: 'Dossier conducteur' };

interface Detail {
  userId: string;
  verificationStatus: string;
  rejectionReason: string | null;
  suspended: boolean;
  verifiedAt: string | null;
  user: { firstName: string | null; lastName: string | null; phone: string };
  documents: { id: string; type: string; status: string; expiresAt: string | null; reviewNote: string | null; createdAt: string; url: string }[];
  vehicles: { id: string; plate: string; brand: string; model: string; color: string; seats: number }[];
}

export default async function DriverDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Chaque consultation des pièces est journalisée par l'API (qui a consulté, quand).
  const d = await apiOrThrow<Detail>(`/admin/drivers/${id}`);
  const expired = (iso: string | null) => !!iso && new Date(iso) < new Date();

  return (
    <>
      <PageHeader title={displayName(d.user)} subtitle={d.user.phone}>
        <Link className="btn" prefetch={false} href="/drivers">← Retour à la liste</Link>
      </PageHeader>

      <Card title="Dossier">
        <KeyValue
          items={[
            ['Statut', <StatusBadge key="s" status={d.verificationStatus} />],
            ['Compte conducteur', d.suspended ? <StatusBadge key="u" status="SUSPENDED" /> : 'Actif'],
            ['Validé le', formatDateTime(d.verifiedAt)],
            ['Motif en cours', d.rejectionReason ?? '—'],
          ]}
        />
        <p className="muted small">La consultation des pièces est enregistrée dans le journal d’audit. Les liens expirent au bout de 2 minutes.</p>
      </Card>

      <Card title="Pièces justificatives">
        <Table head={['Pièce', 'Statut', 'Expire le', 'Déposée le', 'Note', '']} empty={d.documents.length === 0}>
          {d.documents.map((doc) => (
            <tr key={doc.id}>
              <td>{label(DOCUMENT_LABELS, doc.type)}</td>
              <td><StatusBadge status={doc.status} /></td>
              <td>
                {formatDate(doc.expiresAt)} {expired(doc.expiresAt) && <span className="badge bad">Expirée</span>}
              </td>
              <td>{formatDate(doc.createdAt)}</td>
              <td>{doc.reviewNote ?? '—'}</td>
              <td className="right"><a className="btn" href={doc.url} target="_blank" rel="noopener noreferrer">Ouvrir</a></td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="Véhicules">
        <Table head={['Plaque', 'Véhicule', 'Couleur', 'Places passagers']} empty={d.vehicles.length === 0}>
          {d.vehicles.map((v) => (
            <tr key={v.id}>
              <td>{v.plate}</td>
              <td>{v.brand} {v.model}</td>
              <td>{v.color}</td>
              <td>{v.seats}</td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="Décision">
        <form action={reviewDriver} className="stack">
          <input type="hidden" name="id" value={d.userId} />
          <div className="row">
            <Field label="Décision">
              <select name="decision" defaultValue="VERIFIED">
                <option value="VERIFIED">Valider le dossier</option>
                <option value="TO_COMPLETE">Demander des compléments</option>
                <option value="REJECTED">Refuser le dossier</option>
              </select>
            </Field>
          </div>
          <Field label="Motif (obligatoire pour un refus ou une demande de compléments ; transmis au conducteur)">
            <textarea name="note" maxLength={500} />
          </Field>
          <div><SubmitButton variant="primary" confirm="Confirmer cette décision ? Le conducteur sera prévenu.">Enregistrer la décision</SubmitButton></div>
        </form>
        <p className="muted small">Une validation n’est possible que si la pièce d’identité, le permis (non expirés) et un véhicule sont présents.</p>
      </Card>

      <Card title={d.suspended ? 'Réactivation' : 'Suspension du compte conducteur'}>
        <form action={suspendDriver} className="stack">
          <input type="hidden" name="id" value={d.userId} />
          <input type="hidden" name="suspended" value={d.suspended ? 'false' : 'true'} />
          {!d.suspended && <Field label="Motif"><input name="reason" maxLength={500} required /></Field>}
          <div>
            <SubmitButton variant={d.suspended ? 'primary' : 'danger'} confirm={d.suspended ? 'Réactiver ce conducteur ?' : 'Suspendre ce conducteur ?'}>
              {d.suspended ? 'Réactiver' : 'Suspendre'}
            </SubmitButton>
          </div>
        </form>
      </Card>
    </>
  );
}
