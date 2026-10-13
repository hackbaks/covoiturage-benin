import type { TripPreferences } from '../api/types';
import { CONVERSATION_LABELS, LUGGAGE_LABELS, MUSIC_LABELS } from '../lib/labels';
import { Toggle } from '../ui/extras';
import { Body, Chips } from '../ui/kit';

const opts = (labels: Record<string, string>) => Object.keys(labels).map((value) => ({ value, label: labels[value] }));

/** Préférences facultatives du trajet. Une préférence non touchée n'est pas envoyée. */
export function PreferencesEditor({ value, onChange }: { value: TripPreferences; onChange: (p: TripPreferences) => void }) {
  const patch = (key: keyof TripPreferences, v: unknown) => {
    const next: Record<string, unknown> = { ...value };
    if (v === undefined) delete next[key];
    else next[key] = v;
    onChange(next as TripPreferences);
  };
  const pick = (key: 'music' | 'luggage' | 'conversation') => (v: string) => patch(key, value[key] === v ? undefined : v);
  return (
    <>
      <Toggle label="Fumeurs acceptés" value={value.smoking === true} onChange={(v) => patch('smoking', v)} />
      <Toggle label="Animaux acceptés" value={value.pets === true} onChange={(v) => patch('pets', v)} />
      <Toggle label="Climatisation" value={value.airConditioning === true} onChange={(v) => patch('airConditioning', v)} />
      <Body>Musique</Body>
      <Chips options={opts(MUSIC_LABELS)} value={value.music ?? ''} onChange={pick('music')} label="Musique" />
      <Body>Bagages</Body>
      <Chips options={opts(LUGGAGE_LABELS)} value={value.luggage ?? ''} onChange={pick('luggage')} label="Bagages" />
      <Body>Ambiance</Body>
      <Chips options={opts(CONVERSATION_LABELS)} value={value.conversation ?? ''} onChange={pick('conversation')} label="Ambiance" />
    </>
  );
}
