import Link from 'next/link';
import type { Metadata } from 'next';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DocumentsTable, DriverStatusBadge, SuspensionBilanCard, SuspensionInfo, ToneBadge } from '@/components/Stage8VerifViews';
import { Card, Field, KeyValue, PageHeader, StatusBadge, Table } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { DOCUMENT_LABELS, displayName, formatDate, formatDateTime, label } from '@/lib/format';
import { canAccess } from '@/lib/roles';
import { DOCUMENT_REVIEW_ROLES, bilanFromQuery, expiryBadge } from '@/lib/stage8-verif-model';
import { currentRole } from '@/lib/stage8-verif-server';
import { reviewDriver, suspendDriver } from '../actions';

export const metadata: Metadata = { title: 'Dossier conducteur' };

interface Detail {
  userId: string;
  verificationStatus: string;
  rejectionReason: string | null;
  suspended: boolean;
  /** Statut du cahier calculé par l'API ; cause et motif de la suspension en cours. */
  status?: string;
  complementsRequested?: boolean;
  suspendedFor?: string | null;
  suspendedAt?: string | null;
  suspensionReason?: string | null;
  /** Version des règles de pièces exigées appliquée à l'approbation. */
  verifiedPolicyVersion?: number | null;
  verifiedAt: string | null;
  user: { firstName: string | null; lastName: string | null; phone: string };
  documents: { id: string; type: string; status: string; expiresAt: string | null; reviewNote: string | null; createdAt: string; url: string; vehicleId?: string | null }[];
  vehicles: { id: string; plate: string; brand: string; model: string; color: string; seats: number }[];
}

export default async function DriverDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { id } = await params;
  const bilan = bilanFromQuery(await searchParams);
  const role = await currentRole();
  const canReviewDocs = !!role && canAccess(role, { roles: DOCUMENT_REVIEW_ROLES });
  // Chaque consultation des pièces est journalisée par l'API (qui a consulté, quand).
  const d = await apiOrThrow<Detail>(`/admin/drivers/${id}`);
  const personalDocs = d.documents.filter((doc) => !doc.vehicleId);

  return (
    <>
      <PageHeader title={displayName(d.user)} subtitle={d.user.phone}>
        <Link className="btn" prefetch={false} href="/drivers">← Retour à la liste</Link>
      </PageHeader>

      {bilan && <SuspensionBilanCard bilan={bilan} driverName={displayName(d.user)} />}

      <Card title="Dossier">
        <KeyValue
          items={[
            ['Statut du dossier', <span key="s"><DriverStatusBadge driver={d} /> {d.complementsRequested && <ToneBadge label="Compléments demandés" tone="warn" />}</span>],
            ['Statut de la vérification', <StatusBadge key="v" status={d.verificationStatus} />],
            ['Compte conducteur', <SuspensionInfo key="u" driver={d} />],
            ['Version des règles vérifiée', d.verifiedPolicyVersion ? `Version ${d.verifiedPolicyVersion}` : 'Aucune (dossier non approuvé)'],
            ['Validé le', formatDateTime(d.verifiedAt)],
            ['Motif en cours', d.rejectionReason ?? '—'],
          ]}
        />
        <p className="muted small">La consultation des pièces est enregistrée dans le journal d’audit. Les liens expirent au bout de 2 minutes.</p>
      </Card>

      <Card title="Identité : pièces du conducteur">
        <Table head={['Pièce', 'Statut', 'Expire le', 'Déposée le', 'Note', '']} empty={personalDocs.length === 0}>
          {personalDocs.map((doc) => (
            <tr key={doc.id}>
              <td>{label(DOCUMENT_LABELS, doc.type)}</td>
              <td><StatusBadge status={doc.status} /></td>
              <td>
                {formatDate(doc.expiresAt)} {expiryBadge(doc.expiresAt) && <ToneBadge label={expiryBadge(doc.expiresAt)!.label} tone={expiryBadge(doc.expiresAt)!.tone} />}
              </td>
              <td>{formatDate(doc.createdAt)}</td>
              <td>{doc.reviewNote ?? '—'}</td>
              <td className="right"><a className="btn" href={doc.url} target="_blank" rel="noopener noreferrer">Ouvrir</a></td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="Véhicules et pièces">
        {d.vehicles.length === 0 && <p className="muted">Aucun véhicule.</p>}
        {d.vehicles.map((v) => (
          <section key={v.id} aria-label={`Véhicule ${v.plate}`} style={{ marginBottom: 'var(--space-4)' }}>
            <h3>
              {v.plate} · {v.brand} {v.model} <span className="muted small">{v.color}, {v.seats} place{v.seats > 1 ? 's' : ''} passagers</span>{' '}
              <Link className="small" href={`/vehicles/${v.id}`} prefetch={false}>Ouvrir le véhicule</Link>
            </h3>
            <DocumentsTable docs={d.documents.filter((doc) => doc.vehicleId === v.id)} vehicleId={v.id} canReview={canReviewDocs} />
          </section>
        ))}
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
        {d.suspended ? (
          <ConfirmDialog
            trigger="Réactiver"
            title="Réactiver ce conducteur"
            confirmLabel="Réactiver"
            action={suspendDriver}
            fields={{ id: d.userId, suspended: 'false' }}
            reasonRequired={false}
            consequence={<p>Le conducteur peut de nouveau publier s’il remplit les conditions. Les trajets annulés par la suspension ne sont pas rétablis.</p>}
          />
        ) : (
          <ConfirmDialog
            trigger="Suspendre"
            title="Suspendre ce conducteur"
            variant="danger"
            confirmLabel="Suspendre"
            action={suspendDriver}
            fields={{ id: d.userId, suspended: 'true' }}
            reasonLabel="Motif de la suspension (obligatoire, journalisé)"
            consequence={<p>Ses trajets à venir sont annulés et les passagers prévenus (recherche d’un remplacement, sinon remboursement). Un bilan s’affiche juste après.</p>}
          />
        )}
      </Card>
    </>
  );
}
