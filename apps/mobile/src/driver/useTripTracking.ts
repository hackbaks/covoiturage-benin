import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { sendPosition } from '../api';

/** Intervalle minimal entre deux envois : économise batterie et données, et respecte la limite de l'API (30/min). */
export const POSITION_INTERVAL_MS = 15_000;

/** Décide s'il faut envoyer la position maintenant (pure : testée). */
export function shouldSend(lastSentAt: number | null, now: number, intervalMs = POSITION_INTERVAL_MS): boolean {
  return lastSentAt === null || now - lastSentAt >= intervalMs;
}

/**
 * Partage la position du conducteur PENDANT le trajet uniquement, écran ouvert (premier plan). Elle n'est lisible
 * que par les proches ayant reçu un lien de partage, et jamais après la fin du trajet. Aucune collecte en arrière-plan.
 */
export function useTripTracking(tripId: string, active: boolean) {
  const [state, setState] = useState<'off' | 'on' | 'denied' | 'error'>('off');

  useEffect(() => {
    if (!active) {
      setState('off');
      return;
    }
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    let last: number | null = null;

    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return setState('denied');
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.Balanced, timeInterval: POSITION_INTERVAL_MS, distanceInterval: 30 }, (pos) => {
        const now = Date.now();
        if (cancelled || !shouldSend(last, now)) return;
        last = now;
        sendPosition(tripId, { lat: pos.coords.latitude, lng: pos.coords.longitude }).then(() => setState('on'), () => setState('error'));
      });
      if (!cancelled) setState('on');
    })().catch(() => setState('error'));

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [tripId, active]);

  return state;
}
