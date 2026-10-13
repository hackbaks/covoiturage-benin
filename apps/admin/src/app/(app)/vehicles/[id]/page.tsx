import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FileViewer } from '@/components/FileViewer';
import { Card, KeyValue, PageHeader, StatusBadge, Table } from '@/components/ui';
import { api } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { DOCUMENT_LABELS, formatDate, formatDateTime, label } from '@/lib/format';
import { approveVehicle, rejectVehicle } from '../actions';

export const metadata: Metadata = { title: 'Vérification d’un véhicule' };

interface VehicleDetail {
  id: string;
  driverId: string;
  brand: string;
  model: string;
  color: string;
  plate: string;
  seats: number;
  active?: boolean;
  verification: string;
  verifiedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  photos: { id: string; position: number }[];
  documents: { id: string; type: string; status: string; expiresAt: string | null }[];
}

export default async function VehicleReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  // Cet appel journalise la consultation des justificatifs (VEHICLE_DOCUMENTS_VIEWED) ; les liens signés ne sont pas affichés ici.
  const r = await api<VehicleDetail>(EP.vehicle(id));
  if (r.status === 404) notFound();
  if (!r.ok || !r.data) throw new Error(r.error ?? 'Erreur');
  const v = r.data;
  const expired = (iso: string | null) => !!iso && new Date(iso) < new Date();
  const decided = v.verification !== 'PENDING';

  return (
    <>
      <PageHeader title={`${v.brand} ${v.model}`} subtitle={`${v.color} · ${v.plate}`}>
        <Link className="btn" prefetch={false} href="/vehicles">← Retour à la file</Link>
      </PageHeader>

      <Card title="Véhicule">
        <KeyValue
          items={[
            ['Statut', <StatusBadge key="s" status={v.verification} />],
            ['Places passagers', v.seats],
            ['Enregistré le', formatDate(v.createdAt)],
            ['Vérifié le', formatDateTime(v.verifiedAt)],
            ['Motif de refus', v.rejectionReason ?? '—'],
            ['Propriétaire', <Link key="o" href={`/users/${v.driverId}`} prefetch={false}>voir le conducteur</Link>],
          ]}
        />
        <p className="muted small">Les informations d’un véhicule vérifié ne changent plus : le conducteur doit refaire vérifier tout changement.</p>
      </Card>

      <Card title={`Photos (${v.photos.length})`}>
        <p className="muted small">Vérifiez que la couleur, la marque et la plaque correspondent aux informations saisies.</p>
        <FileViewer files={v.photos.map((p, i) => ({ src: `/api/files/vehicle/${v.id}/${p.id}`, label: `Photo ${i + 1}` }))} />
      </Card>

      <Card title="Justificatifs">
        <Table head={['Pièce', 'Statut', 'Expire le', '']} empty={v.documents.length === 0}>
          {v.documents.map((d) => (
            <tr key={d.id}>
              <td>{label(DOCUMENT_LABELS, d.type)}</td>
              <td><StatusBadge status={d.status} /></td>
              <td>{formatDate(d.expiresAt)} {expired(d.expiresAt) && <span className="badge bad">Expirée</span>}</td>
              <td className="right"><a className="btn" href={`/api/files/vehicle/${v.id}/${d.id}`} target="_blank" rel="noopener noreferrer">Ouvrir</a></td>
            </tr>
          ))}
        </Table>
        <p className="muted small">Carte grise, assurance, contrôle technique : optionnels. Chaque ouverture est enregistrée dans le journal d’audit.</p>
      </Card>

      <Card title="Décision">
        <div className="row">
          {!decided && (
            <ConfirmDialog
              trigger="Vérifier le véhicule"
              title="Vérifier le véhicule"
              confirmLabel="Vérifier"
              action={approveVehicle}
              fields={{ id: v.id }}
              reasonRequired={false}
              consequence={<p>Le badge « Véhicule vérifié » apparaît sur ses trajets et le conducteur est prévenu. Au moins une photo est nécessaire.</p>}
            />
          )}
          {v.verification !== 'REJECTED' && (
          <ConfirmDialog
            trigger={decided && v.verification === 'VERIFIED' ? 'Révoquer la vérification' : 'Rejeter'}
            title="Rejeter le véhicule"
            variant="danger"
            confirmLabel="Rejeter"
            action={rejectVehicle}
            fields={{ id: v.id }}
            reasonLabel="Motif du refus (transmis au conducteur)"
            consequence={<p>Le conducteur est prévenu avec ce motif. Si la vérification des véhicules est obligatoire, il ne pourra plus publier avec ce véhicule.</p>}
          />
          )}
        </div>
        {decided && v.verification === 'REJECTED' && <p className="muted small">Ce véhicule a déjà été refusé ; il repasse en attente si le conducteur le modifie.</p>}
      </Card>
    </>
  );
}
