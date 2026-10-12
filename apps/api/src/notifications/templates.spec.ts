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
