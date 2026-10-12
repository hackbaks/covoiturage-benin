import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { apiErrorMessage, recordConsent, updateMe } from '../src/api';
import { useAuth } from '../src/auth/store';
import { Banner, Body, Button, H1, Screen, TextField } from '../src/ui/kit';
import { useTheme } from '../src/ui/theme';

/** Première connexion : prénom (visible des autres membres) et consentement explicite. */
export default function Onboarding() {
  const t = useTheme();
  const { user, setUser } = useAuth();
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [district, setDistrict] = useState(user?.district ?? '');
  const [consent, setConsent] = useState(!!user?.consentAt);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!firstName.trim()) return setError('Indique ton prénom.');
    if (!consent) return setError('Accepte les conditions pour continuer.');
    setBusy(true);
    setError(null);
    try {
      let me = await updateMe({ firstName: firstName.trim(), lastName: lastName.trim() || undefined, district: district.trim() || undefined });
      if (!me.consentAt) await recordConsent().then((c) => (me = { ...me, consentAt: c.consentAt }));
      setUser(me); // la navigation protégée t'amène ensuite à l'accueil
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <H1>Fais connaissance</H1>
      <Body muted>Les autres membres verront ton prénom, jamais ton numéro de téléphone.</Body>
      <TextField label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" maxLength={60} />
      <TextField label="Nom (facultatif)" value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" maxLength={60} />
      <TextField label="Quartier (facultatif)" value={district} onChangeText={setDistrict} hint="Approximatif : n’indique pas ton adresse exacte." maxLength={80} />

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: consent }}
        onPress={() => setConsent(!consent)}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start', minHeight: 48 }}
      >
        <View style={{ width: 26, height: 26, borderRadius: 6, borderWidth: 2, borderColor: t.primary, backgroundColor: consent ? t.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {consent && <Text style={{ color: t.onPrimary, fontWeight: '800' }}>✓</Text>}
        </View>
        <Body style={{ flex: 1 }}>
          J’accepte que mes données (téléphone, trajets, position pendant un trajet) soient utilisées pour faire fonctionner le service. Je peux
          supprimer mon compte à tout moment.
        </Body>
      </Pressable>

      {error && <Banner>{error}</Banner>}
      <Button title="Continuer" onPress={save} loading={busy} />
    </Screen>
  );
}
