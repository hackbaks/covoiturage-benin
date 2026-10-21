import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { apiErrorMessage, saveNotificationPreferences } from '../../src/api';
import { getNotificationPreferencesB } from '../../src/api/stage8-passenger-b';
import type { NotificationPreferencesB } from '../../src/api/stage8-passenger-b';
import type { NotificationPreferences } from '../../src/api/types';
import { mutableGroups } from '../../src/lib/labels';
import { parseHm } from '../../src/lib/search';
import { Toggle } from '../../src/ui/extras';
import { SectionTitle } from '../../src/ui/components';
import { Banner, Body, Button, PageTitle, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

/** Valide la plage silencieuse « HH:MM » → « HH:MM » ; renvoie un message d'erreur ou null. */
export function quietHoursError(q: NotificationPreferences['quietHours']): string | null {
  if (!q.enabled) return null;
  return parseHm(q.start) === null || parseHm(q.end) === null ? 'Heures invalides. Exemple : 22:00 et 07:00.' : null;
}

function Editor({ initial }: { initial: NotificationPreferencesB }) {
  const [prefs, setPrefs] = useState(initial);
  const groups = mutableGroups(initial.mutableTypes);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  useEffect(() => setPrefs(initial), [initial]);
  const save = useMutation({
    mutationFn: () => saveNotificationPreferences({ disabledTypes: prefs.disabledTypes, channels: prefs.channels, quietHours: prefs.quietHours }),
    onSuccess: () => setMessage({ tone: 'good', text: 'Préférences enregistrées.' }),
    onError: (e) => setMessage({ tone: 'bad', text: apiErrorMessage(e) }),
  });
  // Un groupe est actif tant qu'aucun de ses types n'est coupé ; l'interrupteur coupe / rétablit tous ses types.
  const groupOn = (types: string[]) => types.every((t) => !prefs.disabledTypes.includes(t));
  const toggleGroup = (types: string[], on: boolean) =>
    setPrefs((p) => ({ ...p, disabledTypes: on ? p.disabledTypes.filter((t) => !types.includes(t)) : [...new Set([...p.disabledTypes, ...types])] }));
  const error = quietHoursError(prefs.quietHours);

  return (
    <>
      <SectionTitle title="Types de notification" />
      {groups.map((g) => (
        <View key={g.key}>
          <Toggle label={g.label} value={groupOn(g.types)} onChange={(on) => toggleGroup(g.types, on)} />
          {g.hint ? <Body small muted>{g.hint}</Body> : null}
        </View>
      ))}
      <Body small muted>Toujours envoyés, sans interrupteur : paiements et remboursements, rappel de départ, annulation d’un trajet par le conducteur, alertes d’urgence.</Body>

      <SectionTitle title="Canaux" />
      <Toggle label="Notifications sur le téléphone" value={prefs.channels.push} onChange={(v) => setPrefs((p) => ({ ...p, channels: { ...p.channels, push: v } }))} />
      <Toggle label="SMS pour les événements importants" value={prefs.channels.sms} onChange={(v) => setPrefs((p) => ({ ...p, channels: { ...p.channels, sms: v } }))} />
      <Toggle label="E-mail" value={prefs.channels.email} onChange={(v) => setPrefs((p) => ({ ...p, channels: { ...p.channels, email: v } }))} />
      <Body small muted>Les alertes de sécurité et les paiements importants peuvent toujours t’être envoyés.</Body>

      <SectionTitle title="Plage silencieuse" />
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
  const query = useQuery({ queryKey: ['notification-preferences'], queryFn: getNotificationPreferencesB });
  return (
    <Screen>
      <PageTitle eyebrow="Notifications">Préférences</PageTitle>
      <QueryView query={query}>{(p) => <Editor initial={p} />}</QueryView>
    </Screen>
  );
}
