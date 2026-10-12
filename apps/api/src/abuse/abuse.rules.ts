/**
 * Détection des usages incompatibles avec le partage de frais (taxi/VTC déguisé) et des
 * comportements à risque. Fonctions pures : seuils configurables, résultats explicables.
 * Un signalement automatique n'est JAMAIS une sanction : il alimente la file de la modération.
 */
export interface DriverStats {
  userId: string;
  /** Passagers (places) acceptés au cours des dernières 24 h. */
  acceptedPassengers24h: number;
  /** Trajets publiés (hors récurrence générée) au cours des 7 derniers jours. */
  tripsPublished7d: number;
  /** Réservations reçues sur 30 jours, et part annulée par le conducteur. */
  bookings30d: number;
  driverCancelled30d: number;
  /** Nombre d'utilisateurs distincts ayant signalé ce compte sur 30 jours. */
  distinctReporters30d: number;
}

export interface AbuseThresholds {
  passengersPerDay: number;
  tripsPer7d: number;
  cancelRate: number;
  cancelMinBookings: number;
  reporters: number;
}

export const DEFAULT_THRESHOLDS: AbuseThresholds = {
  passengersPerDay: 12,
  tripsPer7d: 25,
  cancelRate: 0.4,
  cancelMinBookings: 5,
  reporters: 3,
};

export interface AbuseFinding {
  kind: 'HIGH_PASSENGER_VOLUME' | 'HIGH_TRIP_VOLUME' | 'HIGH_DRIVER_CANCELLATION' | 'MULTIPLE_REPORTS';
  details: Record<string, number>;
}

export function evaluateAbuse(stats: DriverStats, t: AbuseThresholds = DEFAULT_THRESHOLDS): AbuseFinding[] {
  const findings: AbuseFinding[] = [];
  if (stats.acceptedPassengers24h > t.passengersPerDay) {
    findings.push({ kind: 'HIGH_PASSENGER_VOLUME', details: { passengers24h: stats.acceptedPassengers24h, threshold: t.passengersPerDay } });
  }
  if (stats.tripsPublished7d > t.tripsPer7d) {
    findings.push({ kind: 'HIGH_TRIP_VOLUME', details: { trips7d: stats.tripsPublished7d, threshold: t.tripsPer7d } });
  }
  if (stats.bookings30d >= t.cancelMinBookings) {
    const rate = stats.driverCancelled30d / stats.bookings30d;
    if (rate >= t.cancelRate) {
      findings.push({ kind: 'HIGH_DRIVER_CANCELLATION', details: { rate: Math.round(rate * 100) / 100, bookings30d: stats.bookings30d, threshold: t.cancelRate } });
    }
  }
  if (stats.distinctReporters30d >= t.reporters) {
    findings.push({ kind: 'MULTIPLE_REPORTS', details: { reporters30d: stats.distinctReporters30d, threshold: t.reporters } });
  }
  return findings;
}
