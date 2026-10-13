import { CRITICAL_TYPES, render, toSms } from './templates';

describe('render', () => {
  it('rend les messages en français avec les données de l’événement', () => {
    expect(render('BOOKING_REQUESTED', { passengerName: 'Awa', seats: 2 }).body).toBe('Awa souhaite réserver 2 place(s).');
    expect(render('BOOKING_CANCELLED', { by: 'DRIVER' }).body).toContain('conducteur');
    expect(render('BOOKING_CANCELLED', { by: 'PASSENGER' }).body).toContain('passager');
  });
  it('a un repli pour un type inconnu', () => {
    expect(render('INCONNU').title).toBe('Covoiturage Bénin');
  });
  it('ne plante pas sur des données absentes ou de mauvais type', () => {
    expect(() => render('TRIP_REMINDER', { minutes: undefined, pickup: 42 })).not.toThrow();
    expect(render('DRIVER_REJECTED', { note: 123 }).body).toContain('refusé');
  });
});

describe('notifications de paiement', () => {
  it('annonce le montant en FCFA', () => {
    expect(render('PAYMENT_CONFIRMED', { amountXof: 1800 }).body).toContain('1800 FCFA');
    expect(render('REFUND_DONE', { amountXof: 900 }).body).toContain('900 FCFA');
    expect(render('PAYOUT_RECEIVED', { amountXof: 1620 }).body).toContain('1620 FCFA');
  });
  it('explique un échec sans rien débiter et propose de réessayer', () => {
    const r = render('PAYMENT_FAILED', { reason: 'Solde insuffisant' });
    expect(r.body).toContain('Solde insuffisant');
    expect(r.body).toContain('réessayer');
  });
  it('résiste à un montant ou un motif absent ou invalide', () => {
    expect(render('REFUND_DONE', { amountXof: 'x' }).body).toContain('Le montant');
    expect(render('PAYMENT_FAILED', { reason: 42 }).body).toContain('n’a pas abouti');
  });
  it('couvre aussi le litige et l’expiration du paiement', () => {
    expect(render('PAYMENT_DISPUTED').body).toContain('suspendu');
    expect(render('PAYMENT_EXPIRED').body).toContain('Rien n’a été débité');
  });
  it('autorise le SMS de secours pour les événements financiers critiques', () => {
    for (const t of ['PAYMENT_CONFIRMED', 'PAYMENT_FAILED', 'REFUND_DONE', 'PAYOUT_RECEIVED']) expect(CRITICAL_TYPES.has(t)).toBe(true);
    expect(CRITICAL_TYPES.has('PAYMENT_DISPUTED')).toBe(false);
  });
});

describe('toSms', () => {
  it('tient sur un segment de 160 caractères', () => {
    const sms = toSms({ title: 'T', body: 'x'.repeat(400) });
    expect(sms).toHaveLength(160);
    expect(sms.endsWith('...')).toBe(true);
  });
  it('laisse un message court intact', () => {
    expect(toSms(render('TRIP_CANCELLED'))).toBe('Trajet annulé : Le conducteur a annulé ce trajet.');
  });
});

describe('CRITICAL_TYPES', () => {
  it('limite le SMS de secours aux événements qui engagent le voyage', () => {
    expect(CRITICAL_TYPES.has('BOOKING_ACCEPTED')).toBe(true);
    expect(CRITICAL_TYPES.has('NEW_MESSAGE')).toBe(false);
    expect(CRITICAL_TYPES.has('DOCUMENT_EXPIRING')).toBe(false);
  });
});

describe('notifications d’identité et de véhicule', () => {
  it('annonce la vérification d’identité', () => {
    expect(render('IDENTITY_VERIFIED').title).toBe('Identité vérifiée');
  });
  it('transmet le motif du refus d’identité', () => {
    const r = render('IDENTITY_REJECTED', { note: 'Photo floue.' });
    expect(r.body).toContain('Photo floue.');
    expect(r.body).toContain('nouveau document');
  });
  it('a un texte de repli quand le motif est absent ou mal typé', () => {
    expect(render('IDENTITY_REJECTED', { note: 42 }).body).toContain('refusée');
    expect(render('VEHICLE_REJECTED').body).toContain('refusée');
  });
  it('annonce le badge « Véhicule vérifié »', () => {
    expect(render('VEHICLE_VERIFIED').title).toBe('Véhicule vérifié');
    expect(render('VEHICLE_REJECTED', { note: 'Plaque illisible' }).body).toBe('Plaque illisible');
  });
});
