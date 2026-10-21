import { describe, expect, it } from 'vitest';
import { canAccess, itemForPath, navFor, type AdminRole } from '../roles';
import {
  asPage, asVerificationDashboard, availableDecisions, bilanFromQuery, bilanToQuery, blockReason, buildVerificationTiles, dayToExpiryIso, deriveDriverStatus,
  distanceKm, documentLabel, expiryBadge, expiryState, filterPending, formatTripMoney, isLate, normalizeSuspensionBilan, replacementBadges,
  reviewHref, toDayInput, totalsOf, validateDecision, waitingLabel,
  REFUND_RETRY_ROLES, asRefundRetry, refundRetryConsequence, refundRetryMessage, safeBack,
  type PendingDocument, type SuspensionCancelledTrip,
} from '../stage8-verif-model';

const NOW = new Date('2026-10-20T12:00:00Z');
const inDays = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();

describe('décision sur une pièce', () => {
  it('exige un motif de 3 à 300 caractères hors validation', () => {
    expect(validateDecision('VERIFIED', '')).toBeNull();
    expect(validateDecision('REJECTED', '')).toMatch(/obligatoire/);
    expect(validateDecision('TO_COMPLETE', '  ab ')).toMatch(/au moins 3/);
    expect(validateDecision('REJECTED', 'x'.repeat(301))).toMatch(/300/);
    expect(validateDecision('REJECTED', 'Photo floue')).toBeNull();
    expect(validateDecision('APPROVE', 'ok')).toMatch(/invalide/);
  });
  it('ne propose pas la décision déjà prise', () => {
    expect(availableDecisions('VERIFIED')).toEqual(['REJECTED', 'TO_COMPLETE']);
    expect(availableDecisions('REJECTED')).toEqual(['VERIFIED', 'TO_COMPLETE']);
    expect(availableDecisions('SUBMITTED')).toEqual(['VERIFIED', 'REJECTED', 'TO_COMPLETE']);
  });
  it('libellés de type, y compris passeport et contrôle technique', () => {
    expect(documentLabel('INSURANCE')).toBe('Assurance');
    expect(documentLabel('PASSPORT')).toBe('Passeport');
    expect(documentLabel('TECHNICAL_INSPECTION')).toBe('Contrôle technique');
    expect(documentLabel(null)).toBe('—');
  });
});

describe('dates d’expiration', () => {
  it('avertit sous 30 jours, signale l’expiration, ne dit rien au-delà', () => {
    expect(expiryBadge(inDays(29), NOW)).toEqual({ label: 'Expire dans 29 jours', tone: 'warn' });
    expect(expiryBadge(inDays(1), NOW)?.label).toBe('Expire dans 1 jour');
    expect(expiryBadge(inDays(-2), NOW)).toEqual({ label: 'Expirée', tone: 'bad' });
    expect(expiryBadge(inDays(31), NOW)).toBeNull();
    expect(expiryBadge(null, NOW)).toBeNull();
    expect(expiryState('pas une date', NOW).kind).toBe('none');
  });
  it('convertit un jour saisi en fin de journée au Bénin, et inversement', () => {
    expect(dayToExpiryIso('2027-01-31')).toBe('2027-01-31T22:59:59.000Z');
    expect(toDayInput('2027-01-31T22:59:59.000Z')).toBe('2027-01-31');
    expect(dayToExpiryIso('')).toBeNull();
    expect(dayToExpiryIso('31/01/2027')).toBeNull();
    expect(dayToExpiryIso('2027-02-30')).toBeNull();
    expect(toDayInput(null)).toBe('');
  });
});

describe('file des pièces', () => {
  const doc = (over: Partial<PendingDocument>): PendingDocument => ({ id: 'd', type: 'INSURANCE', vehicleId: 'v', plate: 'AB-123', driverId: 'u', driverName: 'Awa', countryId: 'c', createdAt: inDays(-1), expiresAt: null, ...over });
  it('affiche l’ancienneté et alerte après 48 h', () => {
    expect(waitingLabel(inDays(-0.1), NOW)).toBe('il y a 2 h');
    expect(waitingLabel(inDays(-3), NOW)).toBe('il y a 3 j');
    expect(isLate(inDays(-1), NOW)).toBe(false);
    expect(isLate(inDays(-2), NOW)).toBe(true);
  });
  it('filtre l’ancienneté et l’expiration sur la page chargée', () => {
    const items = [doc({ id: 'a', createdAt: inDays(-3) }), doc({ id: 'b', createdAt: inDays(-1), expiresAt: inDays(10) }), doc({ id: 'c', expiresAt: inDays(90) })];
    expect(filterPending(items, { age: 'late' }, NOW).map((d) => d.id)).toEqual(['a']);
    expect(filterPending(items, { expiry: 'soon' }, NOW).map((d) => d.id)).toEqual(['b']);
    expect(filterPending(items, {}, NOW)).toHaveLength(3);
  });
  it('« Examiner » mène à la pièce du véhicule ou au dossier du conducteur', () => {
    expect(reviewHref({ id: 'd1', vehicleId: 'v1', driverId: 'u1' })).toBe('/vehicles/v1/documents/d1');
    expect(reviewHref({ id: 'd1', vehicleId: null, driverId: 'u1' })).toBe('/drivers/u1');
  });
  it('accepte une page {items,total} ou un tableau, jamais une erreur', () => {
    expect(asPage({ items: [1, 2], total: 9 })).toEqual({ items: [1, 2], total: 9 });
    expect(asPage([1])).toEqual({ items: [1], total: 1 });
    expect(asPage(null)).toEqual({ items: [], total: 0 });
  });
  it('raison de blocage lisible', () => {
    expect(blockReason({ type: 'INSURANCE', state: 'EXPIRED' })).toEqual({ text: 'Assurance expirée', tone: 'bad' });
    expect(blockReason({ type: 'VEHICLE_REGISTRATION', state: 'PENDING' }).tone).toBe('warn');
    expect(blockReason({ type: 'INSURANCE', state: 'AUTRE' }).text).toBe('Assurance autre');
  });
});

describe('statut du dossier conducteur', () => {
  it('reprend le statut de l’API, sinon le déduit', () => {
    expect(deriveDriverStatus({ status: 'DRAFT' })).toBe('DRAFT');
    expect(deriveDriverStatus({ verificationStatus: 'VERIFIED' })).toBe('APPROVED');
    expect(deriveDriverStatus({ verificationStatus: 'VERIFIED', suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' })).toBe('EXPIRED');
    expect(deriveDriverStatus({ verificationStatus: 'VERIFIED', suspended: true, suspendedFor: 'ADMIN' })).toBe('SUSPENDED');
    expect(deriveDriverStatus({ verificationStatus: 'TO_COMPLETE' })).toBe('PENDING_REVIEW');
  });
});

describe('bilan d’une suspension', () => {
  it('lit la forme actuelle de l’API', () => {
    expect(normalizeSuspensionBilan({ userId: 'u', suspended: true, cancelledTrips: 4, notifiedBookings: 9, searching: 5, failedTrips: ['t1'] })).toEqual({ cancelled: 4, notified: 9, searching: 5, failed: 1, refundedPassengers: 0 });
  });
  it('lit la forme du contrat M7', () => {
    expect(normalizeSuspensionBilan({ cancelled: 4, notified: 9, searching: 5, failed: ['a', 'b'], refundedPassengers: 3 })).toEqual({ cancelled: 4, notified: 9, searching: 5, failed: 2, refundedPassengers: 3 });
  });
  it('ne fabrique rien quand la réponse est vide', () => {
    expect(normalizeSuspensionBilan(null)).toBeNull();
    expect(normalizeSuspensionBilan({ userId: 'u' })).toBeNull();
  });
  it('voyage dans l’adresse de la page sans valeur douteuse', () => {
    const b = { cancelled: 4, notified: 9, searching: 5, failed: 1, refundedPassengers: 3 };
    const q = bilanToQuery(b);
    expect(q.br).toBe('3');
    expect(bilanFromQuery(q)).toEqual(b);
    expect(bilanFromQuery({})).toBeNull();
    expect(bilanFromQuery({ bilan: '1', bc: '-3', bn: 'x' })).toEqual({ cancelled: 0, notified: 0, searching: 0, failed: 0, refundedPassengers: 0 });
  });
});

describe('trajets annulés par suspension', () => {
  const trip = (r: Partial<SuspensionCancelledTrip['replacement']>, bookings = 2): SuspensionCancelledTrip => ({
    tripId: 't', cancelledAt: null, cause: 'DRIVER_SUSPENDED', driverId: 'u', driverName: 'Awa', originLabel: 'Cotonou', destinationLabel: 'Parakou', departureAt: inDays(2), bookings,
    replacement: { transferred: 0, refunded: 0, searching: 0, failed: 0, ...r },
  });
  it('un badge par issue, l’échec en premier', () => {
    expect(replacementBadges(trip({ failed: 1, transferred: 2, refunded: 1 }).replacement).map((b) => b.label)).toEqual(['Échec à reprendre (1)', 'Trouvé (2)', 'Remboursé (1)']);
    expect(replacementBadges(trip({}).replacement)).toEqual([]);
  });
  it('totalise le bilan d’un conducteur', () => {
    expect(totalsOf([trip({ transferred: 1, failed: 1 }, 3), trip({ refunded: 2 }, 2)])).toEqual({ trips: 2, bookings: 5, transferred: 1, refunded: 2, searching: 0, failed: 1 });
  });
});

describe('tableau de bord de vérification', () => {
  it('construit trois tuiles qui mènent chacune à sa liste', () => {
    const tiles = buildVerificationTiles({ pendingDocuments: 12, blockedDrivers: 0, blockedVehicles: 0, documentsExpiringIn30Days: 3 });
    expect(tiles.map((t) => [t.title, t.value, t.href])).toEqual([
      ['Pièces à examiner', '12', '/documents/pending'],
      ['Conducteurs bloqués', '0', '/vehicles/blocked'],
      ['Pièces expirant sous 30 jours', '3', '/documents/pending?expiry=soon'],
    ]);
    expect(tiles[0].alert).toBe(true);
    expect(tiles[1].alert).toBe(false);
  });
  it('sans réponse valable, aucune tuile (et jamais de zéro inventé)', () => {
    expect(asVerificationDashboard({ pendingDocuments: 1 })).toBeNull();
    expect(asVerificationDashboard(null)).toBeNull();
    expect(buildVerificationTiles(null)).toEqual([]);
  });
});

describe('trajets : mode, devise, distance', () => {
  it('distance en km et montant dans la devise du trajet', () => {
    expect(distanceKm(12_345)).toMatch(/12,3 km/);
    expect(distanceKm(null)).toBe('—');
    expect(formatTripMoney(2500, 'XOF')).toMatch(/2\s500 FCFA/);
    expect(formatTripMoney(2500, undefined)).toMatch(/FCFA/);
    expect(formatTripMoney(15, 'EUR')).toMatch(/15\s?€/);
    expect(formatTripMoney(null, 'XOF')).toBe('—');
  });
});

describe('accès par rôle (menu et pages)', () => {
  const visible = (role: AdminRole, href: string) => navFor(role).some((i) => i.href === href);
  it('pièces à examiner et véhicules bloqués : vérification, support, super-admin', () => {
    for (const href of ['/documents/pending', '/vehicles/blocked']) {
      expect(['VERIFICATION', 'SUPPORT', 'SUPER_ADMIN'].map((r) => visible(r as AdminRole, href))).toEqual([true, true, true]);
      expect(['MODERATION', 'FINANCE'].map((r) => visible(r as AdminRole, href))).toEqual([false, false]);
    }
  });
  it('trajets annulés : modération, support, super-admin', () => {
    expect(['MODERATION', 'SUPPORT', 'SUPER_ADMIN'].map((r) => visible(r as AdminRole, '/trips/suspension-cancelled'))).toEqual([true, true, true]);
    expect(['VERIFICATION', 'FINANCE'].map((r) => visible(r as AdminRole, '/trips/suspension-cancelled'))).toEqual([false, false]);
  });
  it('les pages dérivées héritent du bon garde', () => {
    expect(canAccess('FINANCE', itemForPath('/documents/pending')!)).toBe(false);
    expect(canAccess('SUPPORT', itemForPath('/vehicles/blocked')!)).toBe(true);
    // la revue d’une pièce relève des véhicules à vérifier : le support n’y entre pas
    expect(canAccess('SUPPORT', itemForPath('/vehicles/abc/documents/def')!)).toBe(false);
    expect(canAccess('VERIFICATION', itemForPath('/vehicles/abc/documents/def')!)).toBe(true);
    // la fiche d’un trajet reste celle des trajets
    expect(canAccess('MODERATION', itemForPath('/trips/abc')!)).toBe(true);
  });
});

describe('reprise des remboursements (A13)', () => {
  it('rôles : modération, finance et super-administrateur seulement', () => {
    const roles: AdminRole[] = ['SUPER_ADMIN', 'SUPPORT', 'VERIFICATION', 'MODERATION', 'FINANCE'];
    expect(roles.filter((r) => canAccess(r, { roles: REFUND_RETRY_ROLES }))).toEqual(['SUPER_ADMIN', 'MODERATION', 'FINANCE']);
  });
  it('message de résultat', () => {
    expect(refundRetryMessage({ requeued: 3, alreadyDone: 0 })).toBe('3 remboursements remis en file.');
    expect(refundRetryMessage({ requeued: 1, alreadyDone: 2 })).toBe('1 remboursement remis en file.');
    expect(refundRetryMessage({ requeued: 0, alreadyDone: 2 })).toBe('Aucun remboursement à reprendre (2 déjà versés).');
    expect(refundRetryMessage({ requeued: 0, alreadyDone: 1 })).toBe('Aucun remboursement à reprendre (1 déjà versé).');
    expect(refundRetryMessage({ requeued: 0, alreadyDone: 0 })).toBe('Aucun remboursement à reprendre.');
  });
  it('conséquence : nombre de passagers concernés', () => {
    expect(refundRetryConsequence(1)).toMatch(/^1 passager a un remboursement en échec/);
    expect(refundRetryConsequence(4)).toMatch(/^4 passagers ont un remboursement en échec/);
  });
  it('lecture défensive de la réponse', () => {
    expect(asRefundRetry({ requeued: 2, alreadyDone: 0 })).toEqual({ requeued: 2, alreadyDone: 0 });
    for (const bad of [null, {}, { requeued: '2', alreadyDone: 0 }, { requeued: 1 }, 'x']) expect(asRefundRetry(bad)).toBeNull();
  });
  it('retour à la liste : filtre et pagination conservés, aucune redirection ailleurs', () => {
    expect(safeBack('/trips/suspension-cancelled?outcome=failed&skip=25')).toBe('/trips/suspension-cancelled?outcome=failed&skip=25');
    expect(safeBack('/trips/suspension-cancelled')).toBe('/trips/suspension-cancelled');
    for (const bad of ['https://evil.example', '//evil.example', '/users', '/trips/suspension-cancelledX', null, undefined, 42]) expect(safeBack(bad)).toBe('/trips/suspension-cancelled');
  });
});
