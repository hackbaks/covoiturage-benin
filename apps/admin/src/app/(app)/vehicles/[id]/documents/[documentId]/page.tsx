import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { DocumentReviewForm } from '@/components/DocumentReviewForm';
import { DocumentViewer } from '@/components/DocumentViewer';
import { ToneBadge } from '@/components/Stage8VerifViews';
import { Card, KeyValue, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { formatDate } from '@/lib/format';
import { availableDecisions, documentLabel, documentStatus, expiryBadge, toDayInput } from '@/lib/stage8-verif-model';
import { reviewVehicleDocument } from './actions';

export const metadata: Metadata = { title: 'Revue d’une pièce' };

interface VehicleDetail {
  id: string;
  brand: string;
  model: string;
  plate: string;
  documents: { id: string; type: string; status: string; expiresAt: string | null; reviewNote?: string | null }[];
}

/** A10 : revue d'une pièce d'un véhicule (carte grise, assurance…), avec navigation entre les pièces du véhicule. */
export default async function DocumentReview({ params }: { params: Promise<{ id: string; documentId: string }> }) {
  const { id, documentId } = await params;
  if (!isUuid(id) || !isUuid(documentId)) notFound();
  // Cet appel journalise la consultation des justificatifs (VEHICLE_DOCUMENTS_VIEWED) ; la pièce elle-même passe par le relais same-origin.
  const r = await api<VehicleDetail>(EP.vehicle(id));
  if (r.status === 404) notFound();
  if (!r.ok || !r.data) throw new Error(r.error ?? 'Erreur');
  const v = r.data;
  const index = v.documents.findIndex((d) => d.id === documentId);
  if (index < 0) notFound();
  const doc = v.documents[index];
  const prev = v.documents[index - 1];
  const next = v.documents[index + 1];
  const st = documentStatus(doc.status);
  const exp = expiryBadge(doc.expiresAt);
  const src = `/api/files/vehicle/${v.id}/${doc.id}`;
  const decisions = availableDecisions(doc.status);

  return (
    <>
      <PageHeader title={`${documentLabel(doc.type)} — ${v.plate}`} subtitle={`${v.brand} ${v.model} · pièce ${index + 1} sur ${v.documents.length}`}>
        <Link className="btn" prefetch={false} href={`/vehicles/${v.id}`}>← Retour au véhicule</Link>
      </PageHeader>

      <nav className="row" aria-label="Pièces du véhicule" style={{ marginBottom: 'var(--space-4)' }}>
        {prev ? <Link className="btn" prefetch={false} href={`/vehicles/${v.id}/documents/${prev.id}`}>← {documentLabel(prev.type)}</Link> : <span className="btn" aria-disabled="true">← Pièce précédente</span>}
        {next ? <Link className="btn" prefetch={false} href={`/vehicles/${v.id}/documents/${next.id}`}>{documentLabel(next.type)} →</Link> : <span className="btn" aria-disabled="true">Pièce suivante →</span>}
      </nav>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', alignItems: 'start' }}>
        <DocumentViewer src={src} label={documentLabel(doc.type)} />

        <div>
          <Card title="Pièce">
            <KeyValue
              items={[
                ['Type', documentLabel(doc.type)],
                ['Statut', <ToneBadge key="s" label={st.label} tone={st.tone} />],
                ['Expiration', <span key="e">{doc.expiresAt ? formatDate(doc.expiresAt) : 'Non renseignée'} {exp && <ToneBadge label={exp.label} tone={exp.tone} />}</span>],
                ['Motif en cours', doc.reviewNote ?? '—'],
              ]}
            />
          </Card>

          <Card title="Décision">
            <DocumentReviewForm action={reviewVehicleDocument} vehicleId={v.id} documentId={doc.id} expiresDay={toDayInput(doc.expiresAt)} decisions={decisions} />
          </Card>

          <Card title="Historique des décisions">
            <p className="muted">
              L’historique détaillé (relecteur, date, motif de chaque décision) n’est pas encore fourni par l’API pour cette pièce.
              Il reste consigné dans le journal d’audit (réservé au super-administrateur).
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
