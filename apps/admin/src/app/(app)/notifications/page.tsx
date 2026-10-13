import type { Metadata } from 'next';
import { ChannelStatsTable } from '@/components/OpsViews';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Card, Field, PageHeader, Table } from '@/components/ui';
import { api, apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';
import { CHANNEL_LABELS } from '@/lib/format';
import { NOTIFICATION_BODY_MAX, NOTIFICATION_CHANNELS, NOTIFICATION_TITLE_MAX, normalizeStats, type NotificationStats } from '@/lib/ops';
import type { AdminRole } from '@/lib/roles';
import { sendNotification } from './actions';

export const metadata: Metadata = { title: 'Notifications' };

const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  PAYMENT_FAILED: 'Paiement échoué', PAYMENT_DISPUTED: 'Paiement en litige', IDENTITY_VERIFIED: 'Identité vérifiée', IDENTITY_REJECTED: 'Identité refusée',
  VEHICLE_VERIFIED: 'Véhicule vérifié', VEHICLE_REJECTED: 'Véhicule refusé',
};

export default async function NotificationsPage() {
  const [stats, me] = await Promise.all([apiOrThrow<NotificationStats>(EP.notificationStats), api<{ role: AdminRole }>(EP.me)]);
  // L'envoi ciblé est réservé au super-administrateur et au support (l'API fait foi).
  const canSend = me.data?.role === 'SUPER_ADMIN' || me.data?.role === 'SUPPORT';

  return (
    <>
      <PageHeader title="Notifications" subtitle={stats.total !== undefined ? `${stats.total} notification${stats.total > 1 ? 's' : ''} sur la période` : 'Suivi des envois'} />

      <Card title="Envois par canal">
        <ChannelStatsTable title="Canal" rows={normalizeStats(stats.byChannel)} />
      </Card>
      <Card title="Envois par type">
        <ChannelStatsTable title="Type" rows={normalizeStats(stats.byType)} labels={NOTIFICATION_TYPE_LABELS} />
      </Card>

      <Card title="Préférences par défaut">
        <Table head={['Type', 'Canaux', 'Activée']} empty={!stats.defaults || stats.defaults.length === 0}>
          {(stats.defaults ?? []).map((d) => (
            <tr key={d.type}>
              <td>{NOTIFICATION_TYPE_LABELS[d.type] ?? d.type}</td>
              <td>{(d.channels ?? []).map((c) => CHANNEL_LABELS[c] ?? c).join(', ') || '—'}</td>
              <td>{d.enabled === false ? 'Non' : 'Oui'}</td>
            </tr>
          ))}
        </Table>
        <p className="muted small">Chaque utilisateur peut ensuite désactiver un type ou un canal ; les événements critiques (paiement, trajet imminent) passent par SMS.</p>
      </Card>

      {canSend && (
        <Card title="Envoi ciblé">
          <p className="muted small">Message à une seule personne, par exemple pour un suivi de dossier. Pas d’envoi de masse depuis cet écran.</p>
          <div className="stack">
            <ConfirmDialog
              trigger="Rédiger une notification"
              title="Envoyer une notification"
              confirmLabel="Envoyer"
              action={sendNotification}
              reasonRequired={false}
              consequence={<p>Le message est envoyé immédiatement à la personne indiquée et ne peut pas être rappelé.</p>}
            >
              <Field label="Identifiant du destinataire (UUID)"><input name="userId" required pattern="[0-9a-fA-F-]{36}" /></Field>
              <Field label="Canal">
                <select name="channel" defaultValue="IN_APP">
                  {NOTIFICATION_CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABELS[c]}</option>)}
                </select>
              </Field>
              <Field label="Titre"><input name="title" required maxLength={NOTIFICATION_TITLE_MAX} /></Field>
              <Field label="Message"><textarea name="body" required maxLength={NOTIFICATION_BODY_MAX} /></Field>
            </ConfirmDialog>
          </div>
        </Card>
      )}
    </>
  );
}
