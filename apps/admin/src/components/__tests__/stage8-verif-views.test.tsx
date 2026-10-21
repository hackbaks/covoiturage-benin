import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from '../ConfirmDialog';
import { DocumentReviewForm } from '../DocumentReviewForm';
import { DocumentViewer } from '../DocumentViewer';
import {
  BlockedVehiclesTable, Counter, DocumentsTable, DriverStatusBadge, LoadError, PendingDocumentsTable, SuspensionBilanCard, SuspensionCancelledTable, SuspensionInfo, SuspensionTripsSummary,
} from '../Stage8VerifViews';
import type { BlockedVehicle, PendingDocument, SuspensionCancelledTrip } from '@/lib/stage8-verif-model';

vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), useFormStatus: () => ({ pending: false }) }));

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const noop = () => {};
const NOW = new Date('2026-10-20T12:00:00Z');
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();

const pending: PendingDocument = { id: 'd1', type: 'INSURANCE', vehicleId: 'v1', plate: 'AB-123-CD', driverId: 'u1', driverName: 'Awa Dossou', countryId: 'c1', createdAt: ago(72), expiresAt: inDays(10) };

describe('A10 visionneuse et formulaire de revue', () => {
  it('la visionneuse ne charge rien avant le clic et offre zoom, rotation, téléchargement', () => {
    const out = html(<DocumentViewer src="/api/files/vehicle/v/d" label="Assurance" />);
    expect(out).not.toContain('<img');
    expect(out).toContain('Afficher la pièce');
    expect(out).toContain('Pivoter de 90°');
    expect(out).toContain('Télécharger');
    expect(out).toContain('Pièce confidentielle');
    expect(out).toContain('Non affichée');
  });
  it('le formulaire propose la date corrigeable et un champ de motif borné à 300', () => {
    const out = html(<DocumentReviewForm action={noop} vehicleId="v" documentId="d" expiresDay="2027-01-31" decisions={['VERIFIED', 'REJECTED', 'TO_COMPLETE']} />);
    expect(out).toContain('type="date" name="expiresAt" value="2027-01-31"');
    expect(out).toContain('name="note" maxLength="300"');
    expect(out).toMatch(/<button[^>]*value="VERIFIED"[^>]*>/);
    expect(out).toMatch(/<button[^>]*value="REJECTED"[^>]*>/);
    expect(out).toMatch(/<button[^>]*value="TO_COMPLETE"[^>]*>/);
    expect(out).toContain('Demander un complément');
    expect(out).toContain('journal d’audit');
  });
  it('n’affiche que les décisions permises', () => {
    const out = html(<DocumentReviewForm action={noop} vehicleId="v" documentId="d" expiresDay="" decisions={['REJECTED', 'TO_COMPLETE']} />);
    expect(out).not.toContain('value="VERIFIED"');
    expect(out).toContain('btn danger');
  });
});

describe('A11 file des pièces', () => {
  it('liste conducteur, véhicule, type, pays, ancienneté (alerte après 48 h) et « Examiner »', () => {
    const out = html(<PendingDocumentsTable items={[pending]} countries={new Map([['c1', 'Bénin']])} canReview now={NOW} />);
    expect(out).toContain('Awa Dossou');
    expect(out).toContain('AB-123-CD');
    expect(out).toContain('Assurance');
    expect(out).toContain('Bénin');
    expect(out).toContain('il y a 3 j');
    expect(out).toContain('Plus de 48 h');
    expect(out).toContain('Expire dans 10 jours');
    expect(out).toContain('href="/vehicles/v1/documents/d1"');
  });
  it('une pièce personnelle mène au dossier ; un rôle en lecture seule n’a pas de bouton', () => {
    const personal = { ...pending, vehicleId: null, plate: null };
    expect(html(<PendingDocumentsTable items={[personal]} countries={new Map()} canReview now={NOW} />)).toContain('href="/drivers/u1"');
    const ro = html(<PendingDocumentsTable items={[pending]} countries={new Map()} canReview={false} now={NOW} />);
    expect(ro).not.toContain('Examiner');
    expect(ro).toContain('Lecture seule');
  });
  it('état vide et état d’erreur', () => {
    expect(html(<PendingDocumentsTable items={[]} countries={new Map()} canReview now={NOW} />)).toContain('Rien à afficher');
    const err = html(<LoadError message="Le serveur est injoignable." />);
    expect(err).toContain('role="alert"');
    expect(err).toContain('Le serveur est injoignable.');
  });
});

describe('A12 véhicules bloqués', () => {
  const blocked: BlockedVehicle = { driverId: 'u1', driverName: 'Awa', driverPhone: '+22997000011', vehicleId: 'v1', plate: 'AB-123', since: '2026-10-01T00:00:00Z', reasons: [{ type: 'INSURANCE', state: 'EXPIRED' }, { type: 'VEHICLE_REGISTRATION', state: 'MISSING' }] };
  it('affiche une raison par pièce avec libellé, masque le téléphone et propose le dossier', () => {
    const out = html(<BlockedVehiclesTable items={[blocked]} canOpenDriver canOpenVehicle />);
    expect(out).toContain('Assurance expirée');
    expect(out).toContain('Carte grise manquante');
    expect(out).not.toContain('+22997000011');
    expect(out).toContain('href="/drivers/u1"');
    expect(out).toContain('Voir le dossier');
  });
  it('sans droit d’ouvrir les fiches, aucune action', () => {
    const out = html(<BlockedVehiclesTable items={[blocked]} canOpenDriver={false} canOpenVehicle={false} />);
    expect(out).not.toContain('Voir le dossier');
    expect(out).toContain('Lecture seule');
  });
  it('compteur et liste vide', () => {
    expect(html(<Counter title="Véhicules bloqués" value={0} />)).toContain('Véhicules bloqués');
    expect(html(<BlockedVehiclesTable items={[]} canOpenDriver canOpenVehicle />)).toContain('Rien à afficher');
  });
});

describe('A13 trajets annulés par suspension', () => {
  const trip = (r: Partial<SuspensionCancelledTrip['replacement']>): SuspensionCancelledTrip => ({
    tripId: 't1', cancelledAt: '2026-10-19T10:00:00Z', cause: 'DRIVER_SUSPENDED', driverId: 'u1', driverName: 'Awa', originLabel: 'Cotonou', destinationLabel: 'Parakou', departureAt: '2026-10-21T08:00:00Z', bookings: 3,
    replacement: { transferred: 0, refunded: 0, searching: 0, failed: 0, ...r },
  });
  it('montre le sort des réservations par badge et met en évidence un échec', () => {
    const out = html(<SuspensionCancelledTable items={[trip({ transferred: 1, refunded: 1, failed: 1 })]} />);
    expect(out).toContain('Cotonou → Parakou');
    expect(out).toContain('Conducteur suspendu');
    expect(out).toContain('Échec à reprendre (1)');
    expect(out).toContain('Trouvé (1)');
    expect(out).toContain('Remboursé (1)');
    expect(out).toContain('href="/trips/t1"');
    expect(out).toContain('outline');
  });
  it('pas d’encadré sans échec, et vide', () => {
    expect(html(<SuspensionCancelledTable items={[trip({ refunded: 3 })]} />)).not.toContain('outline');
    expect(html(<SuspensionCancelledTable items={[]} />)).toContain('Rien à afficher');
  });
});

describe('A13 reprise des remboursements', () => {
  const trip = (failed: number): SuspensionCancelledTrip => ({
    tripId: 't1', cancelledAt: '2026-10-19T10:00:00Z', cause: 'DRIVER_SUSPENDED', driverId: 'u1', driverName: 'Awa', originLabel: 'Cotonou', destinationLabel: 'Parakou', departureAt: '2026-10-21T08:00:00Z', bookings: 3,
    replacement: { transferred: 0, refunded: 1, searching: 0, failed },
  });
  it('bouton « Reprendre les remboursements » sur une ligne en échec, pour un rôle autorisé, avec le nombre de passagers dans la confirmation', () => {
    const out = html(<SuspensionCancelledTable items={[trip(2)]} canRetry retryAction={noop} backTo="/trips/suspension-cancelled?outcome=failed" />);
    expect(out).toContain('Reprendre les remboursements');
    expect(out).toContain('2 passagers ont un remboursement en échec');
    expect(out).toContain('jamais repris');
    expect(out).toContain('name="id" value="t1"');
    expect(out).toContain('name="back" value="/trips/suspension-cancelled?outcome=failed"');
    expect(out).not.toContain('name="reason"'); // simple confirmation, pas de motif
    expect(out).toContain('journal d’audit');
  });
  it('un seul passager : accord au singulier', () => {
    expect(html(<SuspensionCancelledTable items={[trip(1)]} canRetry retryAction={noop} />)).toContain('1 passager a un remboursement en échec');
  });
  it('jamais de bouton sans droit, sans action, ou sans échec', () => {
    expect(html(<SuspensionCancelledTable items={[trip(2)]} retryAction={noop} />)).not.toContain('Reprendre les remboursements');
    expect(html(<SuspensionCancelledTable items={[trip(2)]} canRetry={false} retryAction={noop} />)).not.toContain('Reprendre les remboursements');
    expect(html(<SuspensionCancelledTable items={[trip(2)]} canRetry />)).not.toContain('Reprendre les remboursements');
    expect(html(<SuspensionCancelledTable items={[trip(0)]} canRetry retryAction={noop} />)).not.toContain('Reprendre les remboursements');
    expect(html(<SuspensionCancelledTable items={[trip(2)]} canRetry retryAction={noop} />)).toContain('href="/trips/t1"'); // « Voir » reste là
  });
});

describe('A14 bilan de suspension', () => {
  it('affiche les cinq compteurs et le lien vers la liste des échecs', () => {
    const out = html(<SuspensionBilanCard driverName="Awa Dossou" bilan={{ cancelled: 4, notified: 9, searching: 5, failed: 1, refundedPassengers: 3 }} />);
    expect(out).toContain('>3<');
    expect(out).toContain('Bilan de la suspension de Awa Dossou');
    for (const t of ['Trajets annulés', 'Réservations notifiées', 'Recherches de remplacement en cours', 'Remboursements', 'Échecs à reprendre']) expect(out).toContain(t);
    expect(out).toContain('href="/trips/suspension-cancelled?outcome=failed"');
    expect(out).toContain('role="alert"');
  });
  it('affiche les remboursements, zéro compris, sans mention « non communiqué »', () => {
    const out = html(<SuspensionBilanCard driverName="Awa" bilan={{ cancelled: 0, notified: 0, searching: 0, failed: 0, refundedPassengers: 0 }} />);
    expect(out).not.toContain('Non communiqué');
    expect(out).toContain('passagers remboursés');
    expect(out).toContain('href="/trips/suspension-cancelled"');
    expect(out).not.toContain('role="alert"');
  });
});

describe('A15 à A18', () => {
  it('statut du cahier : libellé et teinte', () => {
    expect(html(<DriverStatusBadge driver={{ status: 'EXPIRED' }} />)).toMatch(/badge warn">Expiré/);
    expect(html(<DriverStatusBadge driver={{ status: 'SUSPENDED' }} />)).toMatch(/badge bad">Suspendu/);
    expect(html(<DriverStatusBadge driver={{ status: 'APPROVED' }} />)).toMatch(/badge ok">Approuvé/);
  });
  it('conducteur suspendu : cause, motif et date', () => {
    const out = html(<SuspensionInfo driver={{ suspended: true, suspendedFor: 'DOCUMENT_EXPIRED', suspensionReason: 'Assurance périmée', suspendedAt: '2026-10-10T08:00:00Z' }} />);
    expect(out).toContain('Pièce expirée (suspension automatique)');
    expect(out).toContain('Assurance périmée');
    expect(html(<SuspensionInfo driver={{ suspended: false }} />)).toContain('Actif');
  });
  it('pièces d’un véhicule : statut, avertissement d’expiration, motif de refus, lien « Examiner »', () => {
    const docs = [
      { id: 'a', type: 'INSURANCE', status: 'VERIFIED', expiresAt: inDays(12) },
      { id: 'b', type: 'VEHICLE_REGISTRATION', status: 'REJECTED', expiresAt: inDays(-3), reviewNote: 'Photo floue' },
    ];
    const out = html(<DocumentsTable docs={docs} vehicleId="v1" canReview now={NOW} />);
    expect(out).toContain('Validée');
    expect(out).toContain('Expire dans 12 jours');
    expect(out).toContain('Expirée');
    expect(out).toContain('Photo floue');
    expect(out).toContain('href="/vehicles/v1/documents/b"');
    expect(html(<DocumentsTable docs={docs} vehicleId="v1" canReview={false} now={NOW} />)).not.toContain('Examiner');
    expect(html(<DocumentsTable docs={[]} vehicleId="v1" canReview now={NOW} />)).toContain('Rien à afficher');
  });
  it('bilan à la suspension d’un utilisateur : totaux, échecs et lien', () => {
    const t: SuspensionCancelledTrip = { tripId: 't', cancelledAt: null, cause: 'DRIVER_SUSPENDED', driverId: 'u', driverName: 'A', originLabel: 'a', destinationLabel: 'b', departureAt: '2026-10-21T08:00:00Z', bookings: 2, replacement: { transferred: 1, refunded: 0, searching: 0, failed: 1 } };
    const out = html(<SuspensionTripsSummary items={[t]} />);
    expect(out).toContain('Réservations concernées');
    expect(out).toContain('href="/trips/suspension-cancelled?outcome=failed"');
    expect(html(<SuspensionTripsSummary items={[]} />)).toContain('Aucun trajet annulé');
  });
  it('suspension : confirmation avec motif obligatoire et conséquence rappelée ; réactivation sans motif', () => {
    const suspend = html(<ConfirmDialog trigger="Suspendre" title="Suspendre ce conducteur" variant="danger" action={noop} fields={{ id: 'u', suspended: 'true' }} consequence={<p>Trajets annulés.</p>} />);
    expect(suspend).toContain('name="reason" required=""');
    expect(suspend).toContain('Trajets annulés.');
    expect(suspend).toContain('name="suspended" value="true"');
    const react = html(<ConfirmDialog trigger="Réactiver" title="Réactiver" action={noop} fields={{ id: 'u', suspended: 'false' }} reasonRequired={false} consequence="ok" />);
    expect(react).not.toContain('name="reason"');
  });
});

describe('charte', () => {
  it('aucune couleur ni police en dur dans les rendus', () => {
    const all = html(<><SuspensionCancelledTable items={[]} /><DocumentViewer src="/x" label="x" /></>);
    expect(all).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|font-family/i);
  });
});
