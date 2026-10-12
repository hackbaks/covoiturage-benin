import { DEFAULT_THRESHOLDS, DriverStats, evaluateAbuse } from './abuse.rules';

const calm: DriverStats = {
  userId: 'u', acceptedPassengers24h: 3, tripsPublished7d: 5, bookings30d: 20, driverCancelled30d: 1, distinctReporters30d: 0,
};
const kinds = (s: DriverStats) => evaluateAbuse(s).map((f) => f.kind);

describe('evaluateAbuse', () => {
  it('ne signale rien pour un conducteur normal', () => {
    expect(evaluateAbuse(calm)).toEqual([]);
  });

  it('signale un volume de passagers incompatible avec le partage de frais', () => {
    expect(kinds({ ...calm, acceptedPassengers24h: 13 })).toEqual(['HIGH_PASSENGER_VOLUME']);
    expect(kinds({ ...calm, acceptedPassengers24h: DEFAULT_THRESHOLDS.passengersPerDay })).toEqual([]); // seuil strict
  });

  it('signale un nombre de trajets publiés anormal', () => {
    expect(kinds({ ...calm, tripsPublished7d: 26 })).toEqual(['HIGH_TRIP_VOLUME']);
  });

  it('exige un minimum de réservations avant de juger le taux d’annulation', () => {
    expect(kinds({ ...calm, bookings30d: 3, driverCancelled30d: 3 })).toEqual([]);
    expect(kinds({ ...calm, bookings30d: 10, driverCancelled30d: 4 })).toEqual(['HIGH_DRIVER_CANCELLATION']);
    expect(kinds({ ...calm, bookings30d: 10, driverCancelled30d: 3 })).toEqual([]);
  });

  it('signale des signalements venant d’utilisateurs distincts', () => {
    expect(kinds({ ...calm, distinctReporters30d: 3 })).toEqual(['MULTIPLE_REPORTS']);
    expect(kinds({ ...calm, distinctReporters30d: 2 })).toEqual([]);
  });

  it('cumule plusieurs constats et reste explicable', () => {
    const f = evaluateAbuse({ ...calm, acceptedPassengers24h: 20, distinctReporters30d: 5 });
    expect(f.map((x) => x.kind)).toEqual(['HIGH_PASSENGER_VOLUME', 'MULTIPLE_REPORTS']);
    expect(f[0].details).toEqual({ passengers24h: 20, threshold: 12 });
  });

  it('respecte des seuils personnalisés', () => {
    expect(evaluateAbuse({ ...calm, acceptedPassengers24h: 5 }, { ...DEFAULT_THRESHOLDS, passengersPerDay: 4 })).toHaveLength(1);
  });
});
