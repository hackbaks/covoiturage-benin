import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiErrorMessage, getNotificationPreferences, saveNotificationPreferences } from '../../src/api';
import type { NotificationPreferences } from '../../src/api/types';
import { NOTIFICATION_TYPES } from '../../src/lib/labels';
import { parseHm } from '../../src/lib/search';
import { Toggle } from '../../src/ui/extras';
import { Banner, Body, Button, H1, H2, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

/** Valide la plage silencieuse « HH:MM » → « HH:MM » ; renvoie un message d'erreur ou null. */
export function quietHoursError(q: NotificationPreferences['quietHours']): string | null {
  if (!q.enabled) return null;
  return parseHm(q.start) === null || parseHm(q.end) === null ? 'Heures invalides. Exemple : 22:00 et 07:00.' : null;
}

function Editor({ initial }: { initial: NotificationPreferences }) {
  const [prefs, setPrefs] = useState(initial);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  useEffect(() => setPrefs(initial), [initial]);
  const save = useMutation({
    mutationFn: () => saveNotificationPreferences(prefs),
    onSuccess: () => setMessage({ tone: 'good', text: 'Préférences enregistrées.' }),
    onError: (e) => setMessage({ tone: 'bad', text: apiErrorMessage(e) }),
  });
  const typeOn = (type: string) => !prefs.disabledTypes.includes(type);
  const toggleType = (type: string, on: boolean) => setPrefs((p) => ({ ...p, disabledTypes: on ? p.disabledTypes.filter((t) => t !== type) : [...p.disabledTypes, type] }));
  const error = quietHoursError(prefs.quietHours);

  return (
    <>
      <H2>Types de notification</H2>
      {NOTIFICATION_TYPES.map((t) => <Toggle key={t.type} label={t.label} value={typeOn(t.type)} onChange={(on) => toggleType(t.type, on)} />)}

      <H2>Canaux</H2>
      <Toggle label="Notifications sur le téléphone" value={prefs.channels.push} onChange={(v) => setPrefs((p) => ({ ...p, channels: { ...p.channels, push: v } }))} />
      <Toggle label="SMS pour les événements importants" value={prefs.channels.sms} onChange={(v) => setPrefs((p) => ({ ...p, channels: { ...p.channels, sms: v } }))} />
      <Toggle label="E-mail" value={prefs.channels.email} onChange={(v) => setPrefs((p) => ({ ...p, channels: { ...p.channels, email: v } }))} />
      <Body small muted>Les alertes de sécurité et les paiements importants peuvent toujours t’être envoyés.</Body>

      <H2>Plage silencieuse</H2>
      <Toggle label="Ne pas me déranger la nuit" value={prefs.quietHours.enabled} onChange={(v) => setPrefs((p) => ({ ...p, quietHours: { ...p.quietHours, enabled: v } }))} />
      {prefs.quietHours.enabled && (
        <>
          <TextField label="De (HH:MM)" value={prefs.quietHours.start} onChangeText={(start) => setPrefs((p) => ({ ...p, quietHours: { ...p.quietHours, start } }))} keyboardType="numbers-and-punctuation" />
          <TextField label="À (HH:MM)" value={prefs.quietHours.end} onChangeText={(end) => setPrefs((p) => ({ ...p, quietHours: { ...p.quietHours, end } }))} keyboardType="numbers-and-punctuation" error={error} hint="Heure du Bénin." />
        </>
      )}
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
      <Button title="Enregistrer" onPress={() => { setMessage(null); save.mutate(); }} loading={save.isPending} disabled={!!error} />
    </>
  );
}

export default function NotificationPreferencesScreen() {
  const query = useQuery({ queryKey: ['notification-preferences'], queryFn: getNotificationPreferences });
  return (
    <Screen>
      <H1>Préférences</H1>
      <QueryView query={query}>{(p) => <Editor initial={p} />}</QueryView>
    </Screen>
  );
}
