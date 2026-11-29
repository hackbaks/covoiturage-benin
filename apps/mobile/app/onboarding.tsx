import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { acceptLegal, apiErrorMessage, getLegalTexts, getMe, httpStatus, updateMe } from '../src/api';
import { useAuth } from '../src/auth/store';
import { BrandHeader } from '../src/ui/BrandHeader';
import { CheckRow } from '../src/ui/CheckRow';
import { Banner, Body, Button, H1, Row, Screen, TextField } from '../src/ui/kit';

/** Première connexion : prénom (visible des autres membres), acceptation des conditions et de la confidentialité. */
export default function Onboarding() {
  const qc = useQueryClient();
  const { user, setUser } = useAuth();
  const texts = useQuery({ queryKey: ['legal-texts'], queryFn: getLegalTexts });
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [district, setDistrict] = useState(user?.district ?? '');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!firstName.trim()) return setError('Indique ton prénom.');
    if (!consent) return setError('Accepte les conditions et la politique de confidentialité pour continuer.');
    const required = (texts.data ?? []).filter((x) => x.document === 'TERMS' || x.document === 'PRIVACY');
    if (required.length < 2) return setError('Les textes ne sont pas encore chargés. Réessaie dans un instant.');
    setBusy(true);
    setError(null);
    try {
      await updateMe({ firstName: firstName.trim(), lastName: lastName.trim() || undefined, district: district.trim() || undefined });
      for (const text of required) await acceptLegal(text.document, text.version);
      setUser(await getMe()); // la navigation protégée t'amène ensuite à l'accueil
    } catch (e) {
      if (httpStatus(e) === 409) void qc.invalidateQueries({ queryKey: ['legal-texts'] }); // textes mis à jour : relire
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BrandHeader />
      <H1>Fais connaissance</H1>
      <Body muted>Les autres membres verront ton prénom, jamais ton numéro de téléphone.</Body>
      <TextField label="Prénom" value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" maxLength={60} />
      <TextField label="Nom (facultatif)" value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" maxLength={60} />
      <TextField label="Quartier (facultatif)" value={district} onChangeText={setDistrict} hint="Approximatif : n’indique pas ton adresse exacte." maxLength={80} />

      <Row wrap>
        <Button title="Lire les conditions" variant="secondary" onPress={() => router.push('/legal/TERMS')} />
        <Button title="Lire la politique de confidentialité" variant="secondary" onPress={() => router.push('/legal/PRIVACY')} />
      </Row>
      <CheckRow checked={consent} onChange={setConsent} label="J’accepte les conditions d’utilisation et la politique de confidentialité">
        J’ai 18 ans ou plus. J’ai lu et j’accepte les conditions d’utilisation et la politique de confidentialité. Je peux supprimer mon compte à tout moment.
      </CheckRow>

      {error && <Banner>{error}</Banner>}
      <Button title="Continuer" onPress={save} loading={busy} />
    </Screen>
  );
}
