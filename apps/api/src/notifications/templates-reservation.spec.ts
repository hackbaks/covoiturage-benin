import { render } from './templates';

describe('notifications de réservation confirmée (8.2, 8.3)', () => {
  it('annonce au conducteur le nouveau passager et les places restantes', () => {
    const r = render('BOOKING_CONFIRMED', { passengerName: 'Awa', seats: 2, seatsLeft: 1 });
    expect(r.body).toContain('Awa');
    expect(r.body).toContain('2 place(s)');
    expect(r.body).toContain('1 place(s) restante(s)');
  });

  it('signale que le trajet est complet', () => {
    expect(render('TRIP_FULL').body).toContain('complet');
  });

  it('résiste à des données absentes', () => {
    expect(() => render('BOOKING_CONFIRMED', { seatsLeft: 'x' })).not.toThrow();
  });
});
