import { canRequest, canTransition, isLateCancellation, responseDeadline } from './booking-rules';

const now = new Date('2026-10-13T08:00:00Z');
const at = (min: number) => new Date(now.getTime() + min * 60_000);

describe('canTransition', () => {
  it('autorise les passages prévus', () => {
    expect(canTransition('PENDING', 'ACCEPTED')).toBe(true);
    expect(canTransition('PENDING', 'EXPIRED')).toBe(true);
    expect(canTransition('ACCEPTED', 'CANCELLED')).toBe(true);
  });
  it('interdit de relancer une demande refusée, expirée ou annulée', () => {
    for (const s of ['REJECTED', 'EXPIRED', 'CANCELLED'] as const) {
      expect(canTransition(s, 'ACCEPTED')).toBe(false);
      expect(canTransition(s, 'PENDING')).toBe(false);
    }
  });
  it('interdit de refuser une réservation déjà acceptée', () => {
    expect(canTransition('ACCEPTED', 'REJECTED')).toBe(false);
    expect(canTransition('ACCEPTED', 'EXPIRED')).toBe(false);
  });
});

describe('canRequest', () => {
  it('exige 20 minutes avant le départ', () => {
    expect(canRequest(now, at(19))).toBe(false);
    expect(canRequest(now, at(20))).toBe(true);
  });
});

describe('responseDeadline', () => {
  it('applique le délai configuré quand le départ est loin', () => {
    expect(responseDeadline(now, at(48 * 60), 12).getTime()).toBe(now.getTime() + 12 * 3_600_000);
  });
  it('s’arrête 15 minutes avant le départ', () => {
    expect(responseDeadline(now, at(60), 12).getTime()).toBe(at(45).getTime());
  });
  it('laisse toujours au moins une minute', () => {
    expect(responseDeadline(now, at(20), 12).getTime()).toBe(at(5).getTime());
    expect(responseDeadline(now, at(10), 12).getTime()).toBe(at(1).getTime());
  });
});

describe('isLateCancellation', () => {
  it('est tardive à moins d’une heure du départ', () => {
    expect(isLateCancellation(now, at(59))).toBe(true);
    expect(isLateCancellation(now, at(61))).toBe(false);
  });
});
