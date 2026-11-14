'use client';

import { useEffect, useRef, useState } from 'react';
import { autocomplete, geocode } from '@/lib/endpoints';
import { tripSuggestions } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { currentPosition, loadSuggestions, SUGGESTION_DELAY_MS, MIN_QUERY_LENGTH, type PlaceValue } from '@/lib/places';
import type { PlaceSuggestion } from '@/lib/api-types';
import { Button, TextField } from './controls';

export type { PlaceValue };

interface PlaceFieldProps {
  label: string;
  value: PlaceValue | null;
  onChange: (v: PlaceValue | null) => void;
  allowCurrentLocation?: boolean;
  hint?: string;
}

/**
 * Champ « lieu » (jumeau de PlaceField du mobile) : saisie assistée par les suggestions du serveur ou position de l'appareil.
 * La valeur n'est renseignée que lorsqu'un lieu précis est choisi ; modifier le texte invalide le lieu choisi.
 */
export function PlaceField({ label, value, onChange, allowCurrentLocation = true, hint }: PlaceFieldProps) {
  const [text, setText] = useState(value?.label ?? '');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0); // ignore les réponses arrivées dans le désordre

  useEffect(() => {
    if (value && text === value.label) return; // lieu déjà choisi : pas de nouvelle recherche
    if (text.trim().length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      return;
    }
    const mine = ++seq.current;
    const id = setTimeout(async () => {
      const found = await loadSuggestions(text, autocomplete, tripSuggestions);
      if (mine === seq.current) setSuggestions(found);
    }, SUGGESTION_DELAY_MS);
    return () => clearTimeout(id);
  }, [text, value]);

  async function pick(s: PlaceSuggestion) {
    seq.current++;
    setSuggestions([]);
    setText(s.label);
    setError(null);
    if (s.location) return onChange({ label: s.label, location: s.location });
    setBusy(true);
    try {
      const g = await geocode(s.label);
      if (g?.location) onChange({ label: s.label, location: g.location });
      else setError('Lieu introuvable. Essaie un autre nom.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function locateMe() {
    setError(null);
    setBusy(true);
    const r = await currentPosition(typeof navigator === 'undefined' ? undefined : navigator.geolocation);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    seq.current++;
    setSuggestions([]);
    setText('Ma position');
    onChange({ label: 'Ma position', location: r.position });
  }

  return (
    <div className="ui-place">
      <TextField
        label={label}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setError(null);
          if (value) onChange(null); // modifier le texte invalide le lieu choisi
        }}
        placeholder="Ville, quartier, carrefour…"
        autoComplete="off"
        autoCorrect="off"
        error={error}
        hint={value ? '✓ Lieu choisi' : hint}
      />
      {suggestions.length > 0 ? (
        <ul className="ui-place__list" aria-label={`Suggestions pour ${label}`}>
          {suggestions.map((s, i) => (
            <li key={`${s.placeId ?? s.label}-${i}`}>
              <button type="button" className="ui-place__option" onClick={() => void pick(s)}>
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {allowCurrentLocation && !value ? <Button title="Utiliser ma position" variant="secondary" onClick={() => void locateMe()} loading={busy} /> : null}
    </div>
  );
}
