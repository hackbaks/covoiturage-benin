import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FileViewer } from '@/components/FileViewer';
import type { IdentityRow } from '@/components/VerificationViews';
import { Card, KeyValue, PageHeader, StatusBadge, Table } from '@/components/ui';
import { api } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import type { AuditEntry } from '@/lib/finance';
import { isUuid } from '@/lib/file-proxy';
import { DOCUMENT_LABELS, displayName, formatDate, formatDateTime, label } from '@/lib/format';
import { maskPhone } from '@/lib/phone';
import { approveIdentity, rejectIdentity } from '../actions';

export const metadata: Metadata = { title: 'Examen d’identité' };

interface Status {
  status: string;
  verified: boolean;
  verifiedAt: string | null;
  rejectionReason: string | null;
  submittedAt: string | null;
}

const ACTION_LABELS: Record<string, string> = {
  IDENTITY_SUBMITTED: 'Dossier déposé',
  IDENTITY_DOCUMENT_VIEWED: 'Pièce consultée',
  IDENTITY_APPROVED: 'Identité vérifiée',
  IDENTITY_REJECTED: 'Dossier refusé',
};

export default async function IdentityReview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const pending = await api<IdentityRow[]>(EP.identityPending, { query: { take: 100 } });
  if (!pending.ok) throw new Error(pending.error ?? 'Erreur');
  const row = pending.data?.find((r) => r.id === id);

  if (!row) {
    return (
      <>
        <PageHeader title="Dossier introuvable" subtitle="Il a déjà été traité, ou il dépasse les 100 premiers dossiers de la file">
          <Link className="btn" prefetch={false} href="/identity">← Retour à la file</Link>
        </PageHeader>
      </>
    );
  }

  const [status, audit] = await Promise.all([
    api<Status>(EP.identityStatus(row.userId)),
    // Journal complet réservé au super-administrateur : pour les autres rôles, l'historique se limite au statut.
    api<AuditEntry[]>(EP.auditLogs, { query: { action: 'IDENTITY', take: 200 } }),
  ]);
  const history = (audit.data ?? []).filter((e) => e.targetId === row.userId);

  return (
    <>
      <PageHeader title={displayName(row.user)} subtitle={`${label(DOCUMENT_LABELS, row.documentType)} · déposée le ${formatDate(row.createdAt)}`}>
        <Link className="btn" prefetch={false} href="/identity">← Retour à la file</Link>
      </PageHeader>

      <div className="grid">
        <Card title="Pièce">
          <FileViewer files={[{ src: `/api/files/identity/${row.id}`, label: label(DOCUMENT_LABELS, row.documentType) }]} />
        </Card>
        <Card title="Personne">
          <KeyValue
            items={[
              ['Téléphone', maskPhone(row.user.phone)],
              ['Statut d’identité', status.data ? <StatusBadge key="s" status={status.data.status} /> : '—'],
              ['Dernier refus', status.data?.rejectionReason ?? '—'],
              ['Profil', <Link key="p" href={`/users/${row.userId}`} prefetch={false}>voir la fiche</Link>],
            ]}
          />
        </Card>
      </div>

      <Card title="Décision">
        <p className="muted small">Comparez le nom, la photo et la validité de la pièce avec le profil. Le motif d’un refus est transmis à la personne.</p>
        <div className="row">
          <ConfirmDialog
            trigger="Approuver"
            title="Approuver l’identité"
            confirmLabel="Approuver"
            action={approveIdentity}
            fields={{ id: row.id }}
            reasonRequired={false}
            consequence={<p>La personne reçoit le badge « Vérifié », visible des autres utilisateurs, et est prévenue.</p>}
          />
          <ConfirmDialog
            trigger="Rejeter"
            title="Rejeter le dossier"
            variant="danger"
            confirmLabel="Rejeter"
            action={rejectIdentity}
            fields={{ id: row.id }}
            reasonLabel="Motif du refus (transmis à la personne)"
            consequence={<p>La personne est prévenue et pourra déposer un nouveau dossier. Le document sera purgé après le délai de conservation.</p>}
          />
        </div>
      </Card>

      <Card title="Historique de cette personne">
        {audit.ok ? (
          <Table head={['Date', 'Événement', 'Détail']} empty={history.length === 0}>
            {history.map((e) => (
              <tr key={e.id}>
                <td>{formatDateTime(e.createdAt)}</td>
                <td>{ACTION_LABELS[e.action] ?? e.action}</td>
                <td className="small">{typeof e.metadata?.reason === 'string' ? e.metadata.reason : '—'}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="muted">
            Le journal détaillé est réservé au super-administrateur. Dépôt le {formatDateTime(status.data?.submittedAt)}
            {status.data?.verifiedAt ? `, vérification le ${formatDateTime(status.data.verifiedAt)}` : ''}.
          </p>
        )}
      </Card>
    </>
  );
}
