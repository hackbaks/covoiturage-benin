import Link from 'next/link';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Table } from '@/components/ui';
import { formatDate, formatDateTime } from '@/lib/format';
import { maskPhone } from '@/lib/phone';
import {
  blockReason, cancelCauseLabel, documentLabel, documentStatus, driverStatus, expiryBadge, isLate, replacementBadges, reviewHref, waitingLabel,
  deriveDriverStatus, hasFailure, refundRetryConsequence, suspensionCauseLabel, totalsOf,
  type BlockedVehicle, type PendingDocument, type SuspensionBilan, type SuspensionCancelledTrip, type Tone,
} from '@/lib/stage8-verif-model';

/** Pastille : une teinte ET un libellé (l'information ne repose jamais sur la couleur seule). */
export function ToneBadge({ label, tone }: { label: string; tone: Tone }) {
  return <span className={`badge ${tone}`}>{label}</span>;
}

export function DriverStatusBadge({ driver }: { driver: { status?: string; verificationStatus?: string; suspended?: boolean; suspendedFor?: string | null } }) {
  const s = driverStatus(deriveDriverStatus(driver));
  return <ToneBadge label={s.label} tone={s.tone} />;
}

/** Erreur de chargement d'une liste : message précis et action possible, sans page blanche. */
export function LoadError({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <div className="flash err" role="alert">
      <strong>Chargement impossible.</strong> {message}
      {children}
    </div>
  );
}

export function Counter({ title, value, hint, alert }: { title: string; value: React.ReactNode; hint?: string; alert?: boolean }) {
  return (
    <div className={`stat${alert ? ' alert' : ''}`}>
      <div className="muted small">{title}</div>
      <div className="value">{value}</div>
      {hint && <div className="muted small">{hint}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ A11

export function PendingDocumentsTable({ items, countries, canReview, now }: { items: PendingDocument[]; countries: Map<string, string>; canReview: boolean; now?: Date }) {
  return (
    <Table head={['Conducteur', 'Véhicule', 'Type de pièce', 'Pays', 'Reçue', 'Expiration', '']} empty={items.length === 0}>
      {items.map((d) => {
        const late = isLate(d.createdAt, now);
        const exp = expiryBadge(d.expiresAt, now);
        return (
          <tr key={d.id}>
            <td>{d.driverName || 'Sans nom'}</td>
            <td>{d.plate ?? <span className="muted">Pièce personnelle</span>}</td>
            <td>{documentLabel(d.type)}</td>
            <td>{(d.countryId && countries.get(d.countryId)) || '—'}</td>
            <td>{waitingLabel(d.createdAt, now)} {late && <ToneBadge label="Plus de 48 h" tone="warn" />}</td>
            <td>{d.expiresAt ? formatDate(d.expiresAt) : '—'} {exp && <ToneBadge label={exp.label} tone={exp.tone} />}</td>
            <td className="right">
              {canReview ? <Link className="btn" prefetch={false} href={reviewHref(d)}>Examiner</Link> : <span className="muted small">Lecture seule</span>}
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

// ------------------------------------------------------------------ A12

export function BlockedVehiclesTable({ items, canOpenDriver, canOpenVehicle }: { items: BlockedVehicle[]; canOpenDriver: boolean; canOpenVehicle: boolean }) {
  return (
    <Table head={['Conducteur', 'Véhicule', 'Raisons du blocage', 'Depuis', '']} empty={items.length === 0}>
      {items.map((v) => (
        <tr key={v.vehicleId}>
          <td>{v.driverName || 'Sans nom'} <span className="muted small">{maskPhone(v.driverPhone)}</span></td>
          <td>{v.plate}</td>
          <td>
            <div className="row" style={{ alignItems: 'center' }}>
              {v.reasons.map((r) => {
                const b = blockReason(r);
                return <ToneBadge key={`${r.type}-${r.state}`} label={b.text} tone={b.tone} />;
              })}
            </div>
          </td>
          <td>{v.since ? formatDate(v.since) : '—'}</td>
          <td className="right">
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              {canOpenDriver && <Link className="btn" prefetch={false} href={`/drivers/${v.driverId}`}>Voir le dossier</Link>}
              {canOpenVehicle && <Link className="btn" prefetch={false} href={`/vehicles/${v.vehicleId}`}>Voir le véhicule</Link>}
              {!canOpenDriver && !canOpenVehicle && <span className="muted small">Lecture seule</span>}
            </div>
          </td>
        </tr>
      ))}
    </Table>
  );
}

// ------------------------------------------------------------------ A13

export function SuspensionCancelledTable({
  items, canRetry = false, retryAction, backTo,
}: {
  items: SuspensionCancelledTrip[];
  /** Rôle autorisé à reprendre les remboursements (le bouton n'est jamais affiché sinon). */
  canRetry?: boolean;
  retryAction?: (formData: FormData) => void | Promise<void>;
  /** Page à laquelle revenir après la reprise (filtre et pagination conservés). */
  backTo?: string;
}) {
  return (
    <Table head={['Annulé le', 'Cause', 'Conducteur', 'Trajet', 'Réservations', 'Remplacement', '']} empty={items.length === 0}>
      {items.map((t) => {
        const badges = replacementBadges(t.replacement);
        return (
          <tr key={t.tripId} style={hasFailure(t) ? { outline: 'var(--border-width-strong) solid var(--danger)', outlineOffset: '-2px' } : undefined}>
            <td>{formatDateTime(t.cancelledAt)}</td>
            <td>{cancelCauseLabel(t.cause)}</td>
            <td><Link href={`/users/${t.driverId}`} prefetch={false}>{t.driverName || 'Sans nom'}</Link></td>
            <td>{t.originLabel} → {t.destinationLabel}<div className="muted small">départ prévu {formatDateTime(t.departureAt)}</div></td>
            <td>{t.bookings}</td>
            <td>
              <div className="row" style={{ alignItems: 'center' }}>
                {badges.length ? badges.map((b) => <ToneBadge key={b.label} label={b.label} tone={b.tone} />) : <span className="muted">Aucune réservation à remplacer</span>}
              </div>
            </td>
            <td className="right">
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                {canRetry && retryAction && hasFailure(t) && (
                  <ConfirmDialog
                    trigger="Reprendre les remboursements"
                    title="Reprendre les remboursements"
                    consequence={refundRetryConsequence(t.replacement.failed)}
                    action={retryAction}
                    fields={{ id: t.tripId, back: backTo ?? '/trips/suspension-cancelled' }}
                    confirmLabel="Reprendre"
                    variant="primary"
                    reasonRequired={false}
                  />
                )}
                <Link className="btn" prefetch={false} href={`/trips/${t.tripId}`}>Voir</Link>
              </div>
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

// ------------------------------------------------------------------ A14

/** Bilan affiché juste après la suspension d'un conducteur. Les compteurs absents de l'API ne sont pas inventés. */
export function SuspensionBilanCard({ bilan, driverName }: { bilan: SuspensionBilan; driverName: string }) {
  return (
    <section className="card" role="status" aria-labelledby="bilan-titre">
      <h2 id="bilan-titre">Bilan de la suspension de {driverName}</h2>
      <p className="muted small">Résultat des annulations déclenchées par la suspension. Les passagers concernés ont été prévenus.</p>
      <div className="grid">
        <Counter title="Trajets annulés" value={bilan.cancelled} />
        <Counter title="Réservations notifiées" value={bilan.notified} />
        <Counter title="Recherches de remplacement en cours" value={bilan.searching} />
        <Counter title="Remboursements" value={bilan.refundedPassengers} hint="passagers remboursés sur le moment" />
        <Counter title="Échecs à reprendre" value={bilan.failed} alert={bilan.failed > 0} />
      </div>
      {bilan.failed > 0 && (
        <p className="field-error" role="alert">
          {bilan.failed === 1 ? '1 trajet n’a pas pu être annulé automatiquement' : `${bilan.failed} trajets n’ont pas pu être annulés automatiquement`} : à reprendre à la main.
        </p>
      )}
      <div className="row">
        <Link className="btn primary" prefetch={false} href={bilan.failed > 0 ? '/trips/suspension-cancelled?outcome=failed' : '/trips/suspension-cancelled'}>
          Voir les trajets annulés par suspension
        </Link>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ A18

export function SuspensionTripsSummary({ items }: { items: SuspensionCancelledTrip[] }) {
  const t = totalsOf(items);
  return (
    <>
      {items.length === 0 ? (
        <p className="muted">Aucun trajet annulé par une suspension de ce conducteur.</p>
      ) : (
        <div className="grid">
          <Counter title="Trajets annulés" value={t.trips} />
          <Counter title="Réservations concernées" value={t.bookings} />
          <Counter title="Remplacements trouvés" value={t.transferred} />
          <Counter title="Remboursés" value={t.refunded} />
          <Counter title="En recherche" value={t.searching} />
          <Counter title="Échecs à reprendre" value={t.failed} alert={t.failed > 0} />
        </div>
      )}
      <Link href={`/trips/suspension-cancelled${t.failed > 0 ? '?outcome=failed' : ''}`} prefetch={false}>Ouvrir la liste des trajets annulés par suspension</Link>
    </>
  );
}

// ------------------------------------------------------------------ A16 / A17

export interface DocRow {
  id: string;
  type: string;
  status: string;
  expiresAt: string | null;
  reviewNote?: string | null;
  createdAt?: string;
  vehicleId?: string | null;
}

/** Tableau des pièces (statut, expiration avec avertissement sous 30 jours, motif de refus, lien « Examiner »). */
export function DocumentsTable({ docs, vehicleId, canReview, now }: { docs: DocRow[]; vehicleId: string; canReview: boolean; now?: Date }) {
  return (
    <Table head={['Pièce', 'Statut', 'Expiration', 'Motif', '']} empty={docs.length === 0}>
      {docs.map((d) => {
        const st = documentStatus(d.status);
        const exp = expiryBadge(d.expiresAt, now);
        return (
          <tr key={d.id}>
            <td>{documentLabel(d.type)}</td>
            <td><ToneBadge label={st.label} tone={st.tone} /></td>
            <td>{d.expiresAt ? formatDate(d.expiresAt) : '—'} {exp && <ToneBadge label={exp.label} tone={exp.tone} />}</td>
            <td className="wide-cell">{d.status === 'REJECTED' || d.status === 'TO_COMPLETE' ? (d.reviewNote ?? <span className="muted">Non communiqué</span>) : <span className="muted">—</span>}</td>
            <td className="right">
              {canReview && <Link className="btn" prefetch={false} href={`/vehicles/${vehicleId}/documents/${d.id}`}>Examiner</Link>}
            </td>
          </tr>
        );
      })}
    </Table>
  );
}

export function SuspensionInfo({ driver }: { driver: { suspended: boolean; suspendedFor?: string | null; suspensionReason?: string | null; suspendedAt?: string | null } }) {
  if (!driver.suspended) return <>Actif</>;
  const cause = suspensionCauseLabel(driver.suspendedFor);
  return (
    <div className="stack">
      <div><ToneBadge label={driverStatus(deriveDriverStatus({ suspended: true, suspendedFor: driver.suspendedFor })).label} tone={deriveDriverStatus({ suspended: true, suspendedFor: driver.suspendedFor }) === 'EXPIRED' ? 'warn' : 'bad'} /></div>
      {cause && <div>Cause : {cause}</div>}
      {driver.suspensionReason && <div>Motif saisi : {driver.suspensionReason}</div>}
      {driver.suspendedAt && <div className="muted small">Depuis le {formatDateTime(driver.suspendedAt)}</div>}
    </div>
  );
}
