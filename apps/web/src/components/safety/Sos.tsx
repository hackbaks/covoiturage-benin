'use client';

import { Phone } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/controls';
import { Banner, Body, Card, H1, H2, Screen } from '@/components/ui/kit';
import type { EmergencyResponse } from '@/lib/api-types';
import { triggerEmergency } from '@/lib/endpoints';
import { FALLBACK_EMERGENCY_NUMBERS, SOS_OFFLINE_MESSAGE, telUrl } from '@/lib/emergency';
import { bestPosition } from '@/lib/sos';

/** Urgence (jumeau de app/sos.tsx) : numéros de secours d'abord, alerte à l'équipe avec la position si elle est disponible. */
export function Sos({ tripId }: { tripId?: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'offline'>('idle');
  const [result, setResult] = useState<EmergencyResponse | null>(null);

  async function alertTeam() {
    setState('sending');
    try {
      navigator.vibrate?.(200);
    } catch {
      /* vibration non supportée : sans importance */
    }
    const pos = await bestPosition(typeof navigator === 'undefined' ? undefined : navigator.geolocation);
    try {
      // Sans position, l'équipe est quand même prévenue : aucune coordonnée n'est inventée.
      const res = await triggerEmergency({ ...(pos ?? {}), tripId, note: pos ? undefined : 'Position indisponible' });
      setResult(res);
      setState('sent');
    } catch {
      setState('offline');
    }
  }

  const numbers = result?.numbers ?? FALLBACK_EMERGENCY_NUMBERS;
  return (
    <Screen>
      <H1>Besoin d’aide ?</H1>
      <Banner tone="warn">En danger immédiat, appelle d’abord les secours. Notre équipe ne peut pas intervenir sur place.</Banner>

      <H2>Appeler les secours</H2>
      {numbers.map((n) => {
        const url = telUrl(n.number);
        return url ? (
          <a key={n.number} href={url} className="ui-button ui-button--danger">
            <Phone size={18} strokeWidth={1.75} aria-hidden="true" /> {n.label} : {n.number}
          </a>
        ) : null;
      })}

      <H2>Prévenir notre équipe</H2>
      {state === 'sent' && result ? <Banner tone="good">{result.message}</Banner> : null}
      {state === 'offline' ? <Banner>{SOS_OFFLINE_MESSAGE}</Banner> : null}
      {state !== 'sent' ? (
        <Card as="section">
          <Body muted>Nous recevons une alerte avec ta position et pouvons te contacter. Ce n’est pas un appel de secours.</Body>
          <Button title={state === 'sending' ? 'Envoi…' : state === 'offline' ? 'Réessayer' : 'Envoyer une alerte'} onClick={() => void alertTeam()} loading={state === 'sending'} />
        </Card>
      ) : null}
    </Screen>
  );
}
