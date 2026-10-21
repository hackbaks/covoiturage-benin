import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { BarChart } from '../BarChart';
import { AUDIT_NOTICE, ConfirmDialog } from '../ConfirmDialog';
import { FileViewer, VIEWER_WARNING } from '../FileViewer';
import { FinanceAuditTable, FinanceSummaryView, LedgerTable, PaymentDetailView, type PaymentDetail } from '../FinanceViews';
import { IncidentTable, IncidentThread } from '../IncidentViews';
import { ChannelStatsTable, ReplacementSummaryView, ReplacementTable, SecurityCards } from '../OpsViews';
import { CancellationForm, CancellationPreview, CommissionForm, CommissionPreview } from '../PolicyForms';
import { ReviewQueue } from '../ReviewQueue';
import { FINANCE_TABS, SectionTabs } from '../SectionTabs';
import { IdentityQueue, VehicleQueue, waitingDays } from '../VerificationViews';
import { StatusBadge } from '../ui';
import type { FinanceSummary } from '@/lib/finance';

vi.mock('react-dom', async (orig) => ({ ...(await orig<typeof import('react-dom')>()), useFormStatus: () => ({ pending: false }) }));

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const noop = () => {};

const summary: FinanceSummary = {
  period: { from: '2026-09-01T00:00:00Z', to: '2026-10-01T00:00:00Z' },
  collectedXof: 100000, commissionsXof: 10000, penaltiesXof: 500, refundedXof: 4000, paidOutXof: 80000,
  payments: [{ status: 'HELD', count: 5, passengerPaysXof: 50000, commissionXof: 5000 }, { status: 'FAILED', count: 2, passengerPaysXof: 0, commissionXof: 0 }],
  payouts: [{ status: 'PENDING', count: 3, amountXof: 20000 }],
  prices: { tripsPublished: 1, averageTripPriceXof: 2500, averagePaidSubtotalXof: 2300 },
};

describe('ConfirmDialog', () => {
  const dialog = html(
    <ConfirmDialog trigger="Rejeter" title="Rejeter le dossier" variant="danger" action={noop} fields={{ id: 'abc' }} consequence={<p>La personne est prévenue.</p>} />,
  );
  it('rappelle la conséquence, exige un motif et annonce la journalisation', () => {
    expect(dialog).toContain('La personne est prévenue.');
    expect(dialog).toContain('<textarea name="reason" required="" minLength="3" maxLength="500"');
    expect(dialog).toContain(AUDIT_NOTICE);
    expect(dialog).toContain('Cette action sera enregistrée');
  });
  it('transmet les identifiants en champs cachés et porte un nom accessible', () => {
    expect(dialog).toContain('<input type="hidden" name="id" value="abc"/>');
    expect(dialog).toContain('aria-labelledby=');
    expect(dialog).toContain('aria-haspopup="dialog"');
    expect(dialog).toContain('btn danger');
  });
  it('sans motif exigé, aucun champ de motif', () => {
    const simple = html(<ConfirmDialog trigger="Approuver" title="Approuver" action={noop} reasonRequired={false} consequence="ok" />);
    expect(simple).not.toContain('name="reason"');
    expect(simple).toContain(AUDIT_NOTICE);
  });
  it('affiche les champs supplémentaires et la longueur de motif propre à l’action', () => {
    const out = html(
      <ConfirmDialog trigger="Supprimer" title="Supprimer" action={noop} reasonRule={{ min: 5, max: 300 }} consequence="x"><input name="extra" /></ConfirmDialog>,
    );
    expect(out).toContain('name="extra"');
    expect(out).toContain('minLength="5" maxLength="300"');
  });
});

describe('FileViewer', () => {
  it('ne charge aucune image avant le clic et avertit de la journalisation', () => {
    const out = html(<FileViewer files={[{ src: '/api/files/identity/1', label: 'Passeport' }]} />);
    expect(out).not.toContain('<img');
    expect(out).toContain(VIEWER_WARNING);
    expect(out).toContain('Non affichée');
    expect(out).toContain('href="/api/files/identity/1"');
    expect(out).toContain('rel="noopener noreferrer"');
  });
  it('indique l’absence de fichier', () => {
    expect(html(<FileViewer files={[]} />)).toContain('Aucun fichier');
  });
});

describe('BarChart', () => {
  it('donne un nom accessible et affiche libellé et valeur de chaque barre', () => {
    const out = html(<BarChart title="Flux" data={[{ label: 'Encaissé', value: 10 }, { label: 'Remboursé', value: 5 }]} />);
    expect(out).toContain('role="img"');
    expect(out).toContain('aria-label="Flux"');
    expect(out).toContain('Encaissé');
    expect(out).toContain('class="chart-bar"');
    expect(out).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);
  });
  it('sans donnée, un message plutôt qu’un graphique vide', () => {
    expect(html(<BarChart title="Vide" data={[]} />)).toContain('Aucune donnée');
  });
});

describe('aperçus de politique', () => {
  it('commission : chiffre l’exemple', () => {
    const out = html(<CommissionPreview policy={{ mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }} priceXof={2000} seats={2} />);
    expect(out).toMatch(/4\s000 FCFA/);
    expect(out).toMatch(/400 FCFA/);
    expect(out).toMatch(/3\s600 FCFA/);
  });
  it('commission invalide : message d’erreur annoncé', () => {
    const out = html(<CommissionPreview policy={{ mode: 'PERCENT', value: 80, chargedTo: 'DRIVER' }} priceXof={2000} seats={2} />);
    expect(out).toContain('role="alert"');
    expect(out).toContain('50 %');
  });
  it('commission : exemple incomplet', () => {
    expect(html(<CommissionPreview policy={{ mode: 'FIXED', value: 100, chargedTo: 'DRIVER' }} priceXof={Number.NaN} seats={2} />)).toContain('Saisissez');
  });
  it('annulation : pénalité et remboursement', () => {
    const tiers = [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }];
    const out = html(<CancellationPreview policy={{ tiers }} paidXof={4000} hours={5} />);
    expect(out).toContain('10 %');
    expect(out).toMatch(/3\s600 FCFA/);
  });
  it('annulation : politique invalide et saisie illisible', () => {
    expect(html(<CancellationPreview policy={{ tiers: [] }} paidXof={4000} hours={5} />)).toContain('Au moins un palier');
    expect(html(<CancellationPreview policy={{ tiers: [{ minHours: 0, penaltyPct: 0 }] }} paidXof={Number.NaN} hours={5} />)).toContain('Saisissez');
  });
});

describe('formulaires de politique', () => {
  it('la commission initiale est préremplie avec un aperçu', () => {
    const out = html(<CommissionForm initial={{ mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }} action={noop} />);
    expect(out).toContain('name="mode"');
    expect(out).toContain('name="chargedTo"');
    expect(out).toContain('value="10"');
    expect(out).toContain('Exemple');
  });
  it('les paliers existants sont repris, avec ajout possible', () => {
    const out = html(<CancellationForm initial={{ tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 0, penaltyPct: 50 }] }} action={noop} />);
    expect(out).toContain('name="minHours-0"');
    expect(out).toContain('name="penaltyPct-1"');
    expect(out).not.toContain('name="minHours-2"');
    expect(out).toContain('Ajouter un palier');
    expect(out).toContain('Retirer');
  });
  it('une grille invalide affiche l’erreur avant l’envoi', () => {
    const out = html(<CancellationForm initial={{ tiers: [{ minHours: 24, penaltyPct: 0 }] }} action={noop} />);
    expect(out).toContain('0 h');
  });
});

describe('vues financières', () => {
  it('le tableau de bord montre montants, prix moyens et répartitions', () => {
    const out = html(<FinanceSummaryView s={summary} />);
    expect(out).toMatch(/100\s000 FCFA/);
    expect(out).toMatch(/2\s500 FCFA/);
    expect(out).toContain('Paiements en échec');
    expect(out).toContain('En séquestre');
    expect(out).toContain('Flux d’argent');
    expect(out).not.toContain('box-shadow');
  });
  it('journal comptable : liens vers le paiement et l’utilisateur, type lisible', () => {
    const out = html(<LedgerTable entries={[{ id: '1', paymentId: '3f2b8c1e-0a4d-4f5e-9b6a-1c2d3e4f5a6b', userId: null, type: 'PENALTY', amountXof: 400, metadata: null, createdAt: '2026-10-01T10:00:00Z' }]} />);
    expect(out).toContain('href="/finance/payments/3f2b8c1e-0a4d-4f5e-9b6a-1c2d3e4f5a6b"');
    expect(out).toContain('Pénalité');
    expect(html(<LedgerTable entries={[]} />)).toContain('Rien à afficher');
  });
  it('journal d’audit financier : libellés lisibles', () => {
    const out = html(<FinanceAuditTable logs={[{ id: '1', actorId: 'abcdef12-0000-0000-0000-000000000000', action: 'FINANCE_REFUND_MANUAL', targetType: 'Payment', targetId: '3f2b8c1e-0a4d-4f5e-9b6a-1c2d3e4f5a6b', metadata: { amountXof: 100 }, createdAt: '2026-10-01T10:00:00Z' }]} />);
    expect(out).toContain('Remboursement manuel');
    expect(out).toContain('abcdef12…');
  });
  it('fiche paiement : montants, remboursements et reversement', () => {
    const p: PaymentDetail = {
      id: 'p', status: 'DISPUTED', method: 'MTN_MOMO', subtotalXof: 4000, commissionXof: 400, passengerPaysXof: 4000, driverNetXof: 3600, refundedXof: 1000,
      payerPhoneMasked: '+229 •• 01', currencyCode: 'XOF', commissionVersion: 1, cancellationVersion: 1, bookingModeSnapshot: 'AUTOMATIC', createdAt: '2026-10-01T10:00:00Z', heldAt: null, payerId: 'a', driverId: 'b',
      refunds: [{ id: 'r', amountXof: 1000, status: 'DONE', reason: 'ADMIN: geste', createdAt: '2026-10-02T10:00:00Z', processedAt: null }],
      payout: { id: 'o', amountXof: 3600, status: 'FROZEN', scheduledFor: null, paidAt: null },
      booking: { id: 'b', seats: 2, status: 'ACCEPTED', bookingModeSnapshot: 'AUTOMATIC', commissionVersion: 1, cancellationVersion: 1, trip: { id: 't', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-10-05T08:00:00Z', fareXof: 2000 } },
    };
    const out = html(<PaymentDetailView p={p} />);
    expect(out).toContain('En litige');
    expect(out).toContain('Cotonou → Porto-Novo');
    expect(out).toMatch(/3\s000 FCFA/);
    expect(out).toContain('Gelé');
    expect(out).toContain('geste');
    const noPayout = html(<PaymentDetailView p={{ ...p, payout: null, refunds: [] }} />);
    expect(noPayout).toContain('Aucun reversement programmé');
  });
});

describe('files de vérification', () => {
  const now = new Date('2026-10-12T12:00:00Z');
  it('compte les jours d’attente sans valeur négative', () => {
    expect(waitingDays('2026-10-09T12:00:00Z', now)).toBe(3);
    expect(waitingDays('2026-10-20T00:00:00Z', now)).toBe(0);
    expect(waitingDays('n’importe quoi', now)).toBe(0);
  });
  it('identité : numéro masqué, pièce nommée, dossier ancien signalé', () => {
    const out = html(<IdentityQueue now={now} rows={[{ id: 'i', userId: 'u', documentType: 'ID_CARD', createdAt: '2026-10-01T00:00:00Z', user: { firstName: 'Awa', lastName: 'K.', phone: '+22997000001' } }]} />);
    expect(out).not.toContain('97000001');
    expect(out).toContain('+229 •• •• •• 01');
    expect(out).toContain('Pièce d&#x27;identité');
    expect(out).toContain('À traiter');
    expect(out).toContain('href="/identity/i"');
  });
  it('véhicules : statut en attente par défaut, nombre de photos', () => {
    const out = html(<VehicleQueue now={now} rows={[{ id: 'v', brand: 'Toyota', model: 'Corolla', color: 'Gris', plate: 'AB-123', createdAt: '2026-10-11T12:00:00Z', owner: { firstName: 'Koffi', lastName: null, phone: '+22961000002' }, photos: [{ id: 'p' }, { id: 'q' }] }]} />);
    expect(out).toContain('En attente');
    expect(out).toContain('Toyota Corolla');
    expect(out).not.toContain('61000002');
    expect(out).toContain('<td>2</td>');
    expect(html(<VehicleQueue rows={[]} />)).toContain('Rien à afficher');
  });
});

describe('évaluations', () => {
  it('signale une contestation et propose la suppression avec motif', () => {
    const out = html(<ReviewQueue moderate={noop} remove={noop} rows={[{ id: 'r1', rating: 2, comment: 'Nul', createdAt: '2026-10-01T10:00:00Z', disputedAt: '2026-10-02T10:00:00Z', disputeReason: 'Faux' }, { id: 'r2', rating: 5, comment: null, createdAt: '2026-10-01T10:00:00Z' }]} />);
    expect(out).toContain('Contestée');
    expect(out).toContain('Faux');
    expect(out).toContain('Supprimer l’évaluation');
    expect(out).toContain('Sans commentaire');
    expect(out).toContain('name="reason"');
  });
});

describe('incidents', () => {
  it('tableau : catégorie, gravité et statut en toutes lettres', () => {
    const out = html(<IncidentTable items={[{ id: 'i', category: 'FRAUD', severity: 'CRITICAL', status: 'INVESTIGATING', createdAt: '2026-10-01T10:00:00Z', reporter: { firstName: 'Awa' } }]} />);
    expect(out).toContain('Fraude présumée');
    expect(out).toContain('Gravité critique');
    expect(out).toContain('En investigation');
    expect(html(<IncidentTable items={[]} />)).toContain('Rien à afficher');
  });
  it('fil : distingue note interne, équipe et utilisateur par le texte', () => {
    const out = html(<IncidentThread messages={[
      { id: '1', body: 'Bonjour', createdAt: '2026-10-01T10:00:00Z' },
      { id: '2', body: 'Nous regardons', createdAt: '2026-10-01T11:00:00Z', fromStaff: true },
      { id: '3', body: 'Voir GPS', createdAt: '2026-10-01T12:00:00Z', fromStaff: true, internal: true },
    ]} />);
    expect(out).toContain('Utilisateur');
    expect(out).toContain('Équipe');
    expect(out).toContain('Note interne');
    expect(html(<IncidentThread messages={[]} />)).toContain('Aucun message');
  });
});

describe('remplacements, notifications, sécurité', () => {
  it('résumé et tableau des remplacements', () => {
    expect(html(<ReplacementSummaryView s={{ total: 3, searching: 1, offered: 0, transferred: 1, refunded: 1, refundedXof: 2000 }} />)).toMatch(/2\s000 FCFA/);
    const out = html(<ReplacementTable items={[{ id: 'r', createdAt: '2026-10-01T10:00:00Z', cause: 'NO_SHOW', status: 'REFUNDED', route: 'Cotonou → Parakou', refundXof: 3000, offers: [{ id: 'o', status: 'DECLINED' }] }]} />);
    expect(out).toContain('Conducteur absent au départ');
    expect(out).toContain('Remboursé automatiquement');
    expect(html(<ReplacementTable items={[]} />)).toContain('Rien à afficher');
  });
  it('statistiques par canal : taux d’échec, « — » sans envoi', () => {
    const out = html(<ChannelStatsTable title="Canal" rows={[{ key: 'SMS', sent: 3, failed: 1, queued: 0 }, { key: 'PUSH', sent: 0, failed: 0, queued: 2 }]} />);
    expect(out).toContain('SMS');
    expect(out).toContain('25 %');
    expect(out).toContain('—');
  });
  it('cartes de sécurité', () => {
    const out = html(<SecurityCards cards={[{ key: 'a', title: 'Paiements en échec', value: 3, href: '/finance/payments', alert: true }]} />);
    expect(out).toContain('stat alert');
    expect(html(<SecurityCards cards={[]} />)).toContain('Aucun indicateur');
  });
});

describe('navigation par onglets et badges', () => {
  it('annonce l’onglet courant', () => {
    const out = html(<SectionTabs tabs={FINANCE_TABS} current="/finance/payouts" />);
    expect(out.match(/aria-current="page"/g)).toHaveLength(1);
    expect(out).toContain('Reversements');
  });
  it('un statut affiche toujours un libellé', () => {
    for (const s of ['HELD', 'FROZEN', 'DRAFT', 'ARCHIVED', 'FULL', 'RECEIVED', 'CRITICAL']) {
      const out = html(<StatusBadge status={s} />);
      expect(out).not.toContain(`>${s}<`);
    }
  });
});
