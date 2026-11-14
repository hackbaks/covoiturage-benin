'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Button, TextField } from '@/components/ui/controls';
import { Toggle } from '@/components/ui/extras';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, H1, H2, Screen } from '@/components/ui/kit';
import type { NotificationPreferences } from '@/lib/api-types';
import { getNotificationPreferences, saveNotificationPreferences } from '@/lib/endpoints-pending';
import { errorMessage } from '@/lib/errors';
import { NOTIFICATION_TYPES } from '@/lib/labels';
import { quietHoursError } from '@/lib/notifications';

function Editor({ initial }: { initial: NotificationPreferences }) {
  const [prefs, setPrefs] = useState(initial);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  useEffect(() => setPrefs(initial), [initial]);
  const save = useMutation({
    mutationFn: () => saveNotificationPreferences(prefs),
    onSuccess: () => setMessage({ tone: 'good', text: 'Préférences enregistrées.' }),
    onError: (e) => setMessage({ tone: 'bad', text: errorMessage(e) }),
  });
  const typeOn = (type: string) => !prefs.disabledTypes.includes(type);
  const toggleType = (type: string, on: boolean) => setPrefs((p) => ({ ...p, disabledTypes: on ? p.disabledTypes.filter((t) => t !== type) : [...p.disabledTypes, type] }));
  const error = quietHoursError(prefs.quietHours);
  const channel = (key: 'push' | 'sms' | 'email') => (v: boolean) => setPrefs((p) => ({ ...p, channels: { ...p.channels, [key]: v } }));

  return (
    <form
      className="ui-screen"
      onSubmit={(e) => {
        e.preventDefault();
        if (error) return;
        setMessage(null);
        save.mutate();
      }}
    >
      <H2>Types de notification</H2>
      {NOTIFICATION_TYPES.map((t) => (
        <Toggle key={t.type} label={t.label} value={typeOn(t.type)} onChange={(on) => toggleType(t.type, on)} />
      ))}

      <H2>Canaux</H2>
      <Toggle label="Notifications sur le téléphone" value={prefs.channels.push} onChange={channel('push')} />
      <Toggle label="SMS pour les événements importants" value={prefs.channels.sms} onChange={channel('sms')} />
      <Toggle label="E-mail" value={prefs.channels.email} onChange={channel('email')} />
      <Body small muted>
        Les alertes de sécurité et les paiements importants peuvent toujours t’être envoyés.
      </Body>

      <H2>Plage silencieuse</H2>
      <Toggle label="Ne pas me déranger la nuit" value={prefs.quietHours.enabled} onChange={(v) => setPrefs((p) => ({ ...p, quietHours: { ...p.quietHours, enabled: v } }))} />
      {prefs.quietHours.enabled ? (
        <>
          <TextField label="De (HH:MM)" value={prefs.quietHours.start} inputMode="numeric" onChange={(e) => setPrefs((p) => ({ ...p, quietHours: { ...p.quietHours, start: e.target.value } }))} />
          <TextField label="À (HH:MM)" value={prefs.quietHours.end} inputMode="numeric" error={error ?? undefined} hint="Heure du Bénin." onChange={(e) => setPrefs((p) => ({ ...p, quietHours: { ...p.quietHours, end: e.target.value } }))} />
        </>
      ) : null}
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
      <Button title="Enregistrer" type="submit" loading={save.isPending} disabled={!!error} />
    </form>
  );
}

export function NotificationPreferencesScreen() {
  const query = useQuery({ queryKey: ['notification-preferences'], queryFn: getNotificationPreferences });
  return (
    <Screen>
      <H1>Préférences</H1>
      <QueryView query={query}>{(p) => <Editor initial={p} />}</QueryView>
    </Screen>
  );
}
