import { pushData } from './notifications.service';

describe('pushData', () => {
  it('joint le type et les identifiants utiles à la navigation', () => {
    expect(pushData('NEW_MESSAGE', { bookingId: 'b1', preview: 'Salut, tel 0197000000' })).toEqual({ type: 'NEW_MESSAGE', bookingId: 'b1' });
    expect(pushData('TRIP_CANCELLED', { tripId: 't1', bookingId: 'b2' })).toEqual({ type: 'TRIP_CANCELLED', tripId: 't1', bookingId: 'b2' });
  });
  it('ne transmet jamais le contenu des messages ni autre donnée personnelle', () => {
    const d = pushData('NEW_MESSAGE', { bookingId: 'b1', preview: 'secret', passengerName: 'Awa', note: 'x' });
    expect(JSON.stringify(d)).not.toMatch(/secret|Awa/);
  });
  it('tolère un contenu absent ou mal typé', () => {
    expect(pushData('X', null)).toEqual({ type: 'X' });
    expect(pushData('X', { bookingId: 42, tripId: {} })).toEqual({ type: 'X' });
  });
});
