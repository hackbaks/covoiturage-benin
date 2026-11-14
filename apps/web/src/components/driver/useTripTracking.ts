'use client';

import { useEffect, useState } from 'react';
import { sendPosition } from '@/lib/endpoints';
import { startTracking, type TrackingState } from '@/lib/tracking';

/** Partage de position du conducteur pendant le trajet, page ouverte (jumeau de useTripTracking du mobile). */
export function useTripTracking(tripId: string, active: boolean): TrackingState {
  const [state, setState] = useState<TrackingState>('off');
  useEffect(() => {
    if (!active) {
      setState('off');
      return;
    }
    return startTracking(typeof navigator === 'undefined' ? undefined : navigator.geolocation, (p) => sendPosition(tripId, p), setState);
  }, [tripId, active]);
  return state;
}
