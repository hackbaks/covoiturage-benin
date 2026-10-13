import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { apiErrorMessage, autocomplete, geocode, tripSuggestions } from '../api';
import { mergePlaceSuggestions } from '../lib/search';
import type { LatLng, PlaceSuggestion } from '../api/types';
import { Button, Row, TextField } from './kit';
import { radius, space, useTheme } from './theme';
import { Text } from './Text';

export interface PlaceValue {
  label: string;
  location: LatLng;
}

/**
 * Champ « lieu » : saisie assistée par les suggestions du serveur (la clé de cartographie ne quitte jamais le serveur)
 * ou position de l'appareil. La valeur n'est renseignée que lorsqu'un lieu précis est choisi.
 */
export function PlaceField({ label, value, onChange, allowCurrentLocation = true, hint }: { label: string; value: PlaceValue | null; onChange: (v: PlaceValue | null) => void; allowCurrentLocation?: boolean; hint?: string }) {
  const t = useTheme();
  const [text, setText] = useState(value?.label ?? '');
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0); // ignore les réponses arrivées dans le désordre

  useEffect(() => {
    if (value && text === value.label) return; // lieu déjà choisi : pas de nouvelle recherche
    if (text.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    const mine = ++seq.current;
    const id = setTimeout(async () => {
      try {
        // Points de rendez-vous et lieux fréquents d'abord, puis l'autocomplétion cartographique ; une panne de l'une n'empêche pas l'autre.
        const [maps, hints] = await Promise.all([autocomplete(text.trim()).catch(() => []), tripSuggestions(text.trim()).catch(() => [])]);
        if (mine === seq.current) setSuggestions(mergePlaceSuggestions(maps, hints).slice(0, 6));
      } catch {
        if (mine === seq.current) setSuggestions([]);
      }
    }, 350);
    return () => clearTimeout(id);
  }, [text, value]);

  async function pick(s: PlaceSuggestion) {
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
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function useMyLocation() {
    setError(null);
    setBusy(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') return setError('Autorise la localisation dans les réglages pour utiliser ta position.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setSuggestions([]);
      setText('Ma position');
      onChange({ label: 'Ma position', location: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
    } catch {
      setError('Position indisponible. Saisis un lieu à la place.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space.sm }}>
      <TextField
        label={label}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setError(null);
          if (value) onChange(null); // modifier le texte invalide le lieu choisi
        }}
        placeholder="Ville, quartier, carrefour…"
        autoCorrect={false}
        error={error}
        hint={value ? '✓ Lieu choisi' : hint}
      />
      {suggestions.length > 0 && (
        <View style={{ borderWidth: 1, borderColor: t.border, borderRadius: radius, backgroundColor: t.surface, overflow: 'hidden' }}>
          {suggestions.map((s, i) => (
            <Pressable
              key={`${s.placeId ?? s.label}-${i}`}
              accessibilityRole="button"
              accessibilityLabel={`Choisir ${s.label}`}
              onPress={() => pick(s)}
              style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: space.md, borderTopWidth: i ? 1 : 0, borderTopColor: t.border }}
            >
              <Text style={{ color: t.text, fontSize: 16 }}>{s.label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {allowCurrentLocation && !value && (
        <Row>
          <Button title="Utiliser ma position" variant="secondary" onPress={useMyLocation} loading={busy} />
        </Row>
      )}
    </View>
  );
}
