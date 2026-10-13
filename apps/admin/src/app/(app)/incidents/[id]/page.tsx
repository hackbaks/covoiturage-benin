import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { IncidentThread } from '@/components/IncidentViews';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, Field, KeyValue, PageHeader, StatusBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { INCIDENT_CATEGORY_LABELS, displayName, formatDateTime, label } from '@/lib/format';
import { INCIDENT_ACTIONS, INCIDENT_ACTION_LABELS, isOpenIncident, isReceivedIncident, type Incident } from '@/lib/incidents';
import { escalateIncident, resolveIncident, sendIncidentMessage, takeIncident } from '../actions';

export const metadata: Metadata = { title: 'Incident' };

export default async function IncidentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const r = await api<Incident>(EP.incident(id));
  if (r.status === 404) notFound();
  if (!r.ok || !r.data) throw new Error(r.error ?? 'Erreur');
  const i = r.data;
  const open = isOpenIncident(i);

  return (
    <>
      <PageHeader title={label(INCIDENT_CATEGORY_LABELS, i.category)} subtitle={`Reçu le ${formatDateTime(i.createdAt)}`}>
        <Link className="btn" prefetch={false} href="/incidents">← Retour aux incidents</Link>
      </PageHeader>

      <Card title="Dossier">
        <KeyValue
          items={[
            ['Statut', <StatusBadge key="s" status={i.status} />],
            ['Gravité', <StatusBadge key="g" status={i.severity} />],
            ['Signalé par', i.reporter ? displayName(i.reporter) : '—'],
            ['Trajet', i.tripId ? <Link key="t" href={`/trips/${i.tripId}`} prefetch={false}>ouvrir le trajet</Link> : '—'],
            ['Paiement', i.paymentId ? <Link key="p" href={`/finance/payments/${i.paymentId}`} prefetch={false}>ouvrir le paiement</Link> : '—'],
            ['Description', i.description ?? '—'],
            ['Résolution', i.resolution ?? '—'],
          ]}
        />
      </Card>

      <Card title="Messages">
        <IncidentThread messages={i.messages ?? []} />
        {open && (
          <form action={sendIncidentMessage} className="stack">
            <input type="hidden" name="id" value={i.id} />
            <Field label="Nouveau message"><textarea name="message" required minLength={2} maxLength={1000} /></Field>
            <label className="inline"><input type="checkbox" name="internal" /> Note interne (non transmise aux utilisateurs)</label>
            <div><SubmitButton variant="primary" pendingText="Envoi…">Envoyer</SubmitButton></div>
          </form>
        )}
      </Card>

      {open && (
        <Card title="Actions">
          <p className="muted small">Les mesures ci-dessous sont enregistrées dans le journal d’audit. Un remboursement ou un gel de fonds se fait depuis la fiche du paiement.</p>
          <div className="row">
            {isReceivedIncident(i) && (
              <form action={takeIncident}>
                <input type="hidden" name="id" value={i.id} />
                <input type="hidden" name="status" value="IN_REVIEW" />
                <SubmitButton pendingText="…">Prendre en charge</SubmitButton>
              </form>
            )}
            {i.paymentId && <Link className="btn" href={`/finance/payments/${i.paymentId}`} prefetch={false}>Remboursement ou gel (finance)</Link>}
            {i.targetId && <Link className="btn" href={`/users/${i.targetId}`} prefetch={false}>Suspension (fiche de la personne)</Link>}
            <ConfirmDialog
              trigger="Escalader"
              title="Escalader l’incident"
              variant="danger"
              confirmLabel="Escalader"
              action={escalateIncident}
              fields={{ id: i.id }}
              reasonLabel="Motif de l’escalade (obligatoire)"
              consequence={<p>L’incident est signalé comme à transmettre aux autorités ou à la direction. Précisez les faits graves ou le risque.</p>}
            />
            <ConfirmDialog
              trigger="Résoudre"
              title="Résoudre l’incident"
              confirmLabel="Résoudre"
              action={resolveIncident}
              fields={{ id: i.id }}
              reasonLabel="Résolution (obligatoire : ce qui a été décidé et fait)"
              consequence={<p>Les parties sont informées de la clôture. La résolution reste consultable dans le dossier.</p>}
            >
              <label>
                Mesure principale prise
                <select name="action" defaultValue="NONE">
                  {INCIDENT_ACTIONS.map((a) => <option key={a} value={a}>{INCIDENT_ACTION_LABELS[a]}</option>)}
                </select>
              </label>
            </ConfirmDialog>
          </div>
        </Card>
      )}
    </>
  );
}
