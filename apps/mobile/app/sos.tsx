import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { triggerEmergency } from '../src/api';
import { requireUuidParam } from '../src/lib/ids';
import type { EmergencyResponse } from '../src/api/types';
import { FALLBACK_EMERGENCY_NUMBERS, SOS_OFFLINE_MESSAGE, telUrl } from '../src/lib/emergency';
import { Banner, Body, Button, Card, H1, H2, Screen } from '../src/ui/kit';

/** Meilleure position disponible en quelques secondes ; jamais bloquant : une alerte sans position vaut mieux que pas d'alerte. */
async function bestPosition(timeoutMs = 8000): Promise<{ lat: number; lng: number } | null> {
  try {
    const perm = await Location.getForegroundPermissionsAsync();
    if (perm.status !== 'granted' && !(await Location.requestForegroundPermissionsAsync()).granted) return null;
    const fresh = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    const timeout = new Promise<null>((r) => setTimeout(() => r(null), timeoutMs));
    const pos = (await Promise.race([fresh, timeout])) ?? (await Location.getLastKnownPositionAsync());
    return pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude } : null;
  } catch {
    return null;
  }
}

export default function Sos() {
  // Une alerte SOS ne doit jamais être bloquée : un identifiant de trajet invalide est simplement ignoré.
  const tripId = requireUuidParam(useLocalSearchParams<{ tripId?: string }>().tripId) ?? undefined;
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'offline'>('idle');
  const [result, setResult] = useState<EmergencyResponse | null>(null);

  async function alert() {
    setState('sending');
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    const pos = await bestPosition();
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
        return url ? <Button key={n.number} title={`📞 ${n.label} : ${n.number}`} variant="danger" onPress={() => void Linking.openURL(url)} /> : null;
      })}

      <H2>Prévenir notre équipe</H2>
      {state === 'sent' && result && <Banner tone="good">{result.message}</Banner>}
      {state === 'offline' && <Banner>{SOS_OFFLINE_MESSAGE}</Banner>}
      {state !== 'sent' && (
        <Card>
          <Body muted>Nous recevons une alerte avec ta position et pouvons te contacter. Ce n’est pas un appel de secours.</Body>
          <Button title={state === 'sending' ? 'Envoi…' : state === 'offline' ? 'Réessayer' : 'Envoyer une alerte'} onPress={alert} loading={state === 'sending'} />
        </Card>
      )}
    </Screen>
  );
}
