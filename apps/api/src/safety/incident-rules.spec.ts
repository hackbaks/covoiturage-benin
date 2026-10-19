import { INCIDENT_STATUS_INPUTS, normalizeStatus, outcomeOfAction, canHandle, canMoveIncident, canMoveMoney, canSuspend, categoryOf, isClosed, isOwnAttachment, freezeAllowedByState, isHandler } from './incident-rules';

describe('états d’un incident', () => {
  it('suit Reçu -> En attente de détails -> En investigation -> Résolu', () => {
    expect(canMoveIncident('OPEN', 'WAITING_DETAILS')).toBe(true);
    expect(canMoveIncident('WAITING_DETAILS', 'IN_REVIEW')).toBe(true);
    expect(canMoveIncident('IN_REVIEW', 'RESOLVED')).toBe(true);
    expect(canMoveIncident('IN_REVIEW', 'WAITING_DETAILS')).toBe(true); // précisions redemandées
  });
  it('ne revient jamais à « Reçu » et ne sort pas d’un état final', () => {
    expect(canMoveIncident('IN_REVIEW', 'OPEN')).toBe(false);
    expect(canMoveIncident('RESOLVED', 'IN_REVIEW')).toBe(false);
    expect(canMoveIncident('DISMISSED', 'OPEN')).toBe(false);
    expect(isClosed('RESOLVED') && isClosed('DISMISSED') && !isClosed('IN_REVIEW')).toBe(true);
  });
});

describe('catégories', () => {
  it('rattache les anciens motifs à une catégorie', () => {
    expect(categoryOf('HARASSMENT')).toBe('BEHAVIOR');
    expect(categoryOf('OVERCHARGING')).toBe('PAYMENT');
    expect(categoryOf('GPS')).toBe('GPS');
    expect(categoryOf('INCONNU')).toBe('OTHER');
  });
});

describe('droits de traitement', () => {
  it('la finance ne traite que les dossiers d’argent', () => {
    expect(canHandle('FINANCE', { reason: 'PAYMENT', paymentId: null })).toBe(true);
    expect(canHandle('FINANCE', { reason: 'BEHAVIOR', paymentId: 'p' })).toBe(true);
    expect(canHandle('FINANCE', { reason: 'BEHAVIOR', paymentId: null })).toBe(false);
  });
  it('support, modération et super-administrateur traitent tout ; la vérification et les utilisateurs rien', () => {
    for (const r of ['SUPPORT', 'MODERATION', 'SUPER_ADMIN'] as const) expect(canHandle(r, { reason: 'GPS', paymentId: null })).toBe(true);
    expect(canHandle('VERIFICATION', { reason: 'GPS', paymentId: null })).toBe(false);
    expect(canHandle(null, { reason: 'GPS', paymentId: null })).toBe(false);
  });
  it('l’argent et la suspension sont réservés', () => {
    expect(canMoveMoney('FINANCE') && canMoveMoney('SUPER_ADMIN')).toBe(true);
    expect(canMoveMoney('SUPPORT') || canMoveMoney('MODERATION') || canMoveMoney(null)).toBe(false);
    expect(canSuspend('MODERATION') && canSuspend('SUPER_ADMIN')).toBe(true);
    expect(canSuspend('SUPPORT') || canSuspend('FINANCE')).toBe(false);
  });
});

describe('pièces jointes', () => {
  it('n’accepte que l’espace de dépôt de l’auteur', () => {
    expect(isOwnAttachment('u1', 'incidents/u1/a.jpg')).toBe(true);
    expect(isOwnAttachment('u1', 'incidents/u2/a.jpg')).toBe(false);
    expect(isOwnAttachment('u1', 'incidents/u1/../u2/a.jpg')).toBe(false);
    expect(isOwnAttachment('u1', 'identity/u1/a.jpg')).toBe(false);
    expect(isOwnAttachment('u1', 'incidents/u1/a b.jpg')).toBe(false);
  });
});

describe('vocabulaire du back-office', () => {
  it('convertit les anciens statuts et laisse les autres', () => {
    expect(normalizeStatus('RECEIVED')).toBe('OPEN');
    expect(normalizeStatus('AWAITING_DETAILS')).toBe('WAITING_DETAILS');
    expect(normalizeStatus('INVESTIGATING')).toBe('IN_REVIEW');
    expect(normalizeStatus('RESOLVED')).toBe('RESOLVED');
    expect(normalizeStatus(undefined)).toBeUndefined();
    expect(INCIDENT_STATUS_INPUTS).toContain('INVESTIGATING');
  });
  it('convertit la mesure prise en issue', () => {
    expect(outcomeOfAction('REFUND')).toMatchObject({ outcome: 'REFUND_FULL', suspendTarget: false });
    expect(outcomeOfAction('SUSPENSION')).toMatchObject({ outcome: 'NO_FINANCIAL_ACTION', suspendTarget: true });
    expect(outcomeOfAction('ESCALATION').escalate).toBe(true);
    expect(outcomeOfAction('NONE')).toEqual({ outcome: 'NO_FINANCIAL_ACTION', suspendTarget: false, escalate: false });
  });
});

describe('gel automatique des fonds (revue de sécurité H1)', () => {
  it('n’est permis que pour un trajet commencé ou terminé et une réservation acceptée', () => {
    expect(freezeAllowedByState('IN_PROGRESS', 'ACCEPTED')).toBe(true);
    expect(freezeAllowedByState('COMPLETED', 'ACCEPTED')).toBe(true);
    for (const trip of ['DRAFT', 'SCHEDULED', 'CANCELLED', 'ARCHIVED']) expect(freezeAllowedByState(trip, 'ACCEPTED')).toBe(false);
    for (const booking of ['PENDING', 'AWAITING_PAYMENT', 'CANCELLED', 'REJECTED']) expect(freezeAllowedByState('IN_PROGRESS', booking)).toBe(false);
  });

  it('seuls les rôles de traitement sont des gestionnaires d’incidents', () => {
    expect(isHandler('SUPPORT')).toBe(true);
    expect(isHandler('FINANCE')).toBe(true);
    expect(isHandler('VERIFICATION')).toBe(false);
    expect(isHandler(null)).toBe(false);
  });
});
