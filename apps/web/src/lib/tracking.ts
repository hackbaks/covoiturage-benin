import type { LatLng } from './api-types';

/** Intervalle minimal entre deux envois : économise batterie et données, et respecte la limite de l'API (30/min). Identique au mobile. */
export const POSITION_INTERVAL_MS = 15_000;

/** Décide s'il faut envoyer la position maintenant. */
export function shouldSend(lastSentAt: number | null, now: number, intervalMs = POSITION_INTERVAL_MS): boolean {
  return lastSentAt === null || now - lastSentAt >= intervalMs;
}

export type TrackingState = 'off' | 'on' | 'denied' | 'error';

type Geo = Pick<Geolocation, 'watchPosition' | 'clearWatch'>;

/**
 * Partage la position PENDANT le trajet uniquement, page ouverte (une PWA ne peut pas suivre en arrière-plan : c'est dit à l'utilisateur).
 * Elle n'est lisible que par les proches ayant reçu un lien de partage. Renvoie la fonction d'arrêt.
 */
export function startTracking(
  geo: Geo | undefined,
  send: (p: LatLng) => Promise<unknown>,
  onState: (s: TrackingState) => void,
  now: () => number = Date.now,
): () => void {
  if (!geo) {
    onState('error');
    return () => undefined;
  }
  let last: number | null = null;
  let stopped = false;
  const id = geo.watchPosition(
    (pos) => {
      const t = now();
      if (stopped || !shouldSend(last, t)) return;
      last = t;
      send({ lat: pos.coords.latitude, lng: pos.coords.longitude }).then(
        () => !stopped && onState('on'),
        () => !stopped && onState('error'),
      );
    },
    (err) => onState(err.code === 1 ? 'denied' : 'error'),
    { enableHighAccuracy: false, maximumAge: 10_000, timeout: 20_000 },
  );
  onState('on');
  return () => {
    stopped = true;
    geo.clearWatch(id);
  };
}
