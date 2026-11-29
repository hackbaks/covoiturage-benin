import { router } from 'expo-router';
import { useState } from 'react';
import { requestOtp, apiErrorMessage } from '../../src/api';
import { normalizePhone } from '../../src/lib/phone';
import { BrandHeader } from '../../src/ui/BrandHeader';
import { Banner, Body, Button, H1, Screen, TextField } from '../../src/ui/kit';

export default function Login() {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    const phone = normalizePhone(input);
    if (!phone) {
      setError('Numéro invalide. Exemple : 01 97 00 00 00');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await requestOtp(phone);
      router.push({ pathname: '/code', params: { phone } });
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <BrandHeader />
      <H1>Tu vas quelque part ?</H1>
      <Body muted>Ne fais pas forcément le trajet seul. Partage ta route entre Porto-Novo, Cotonou et au-delà.</Body>
      <TextField
        label="Numéro de téléphone"
        value={input}
        onChangeText={(v) => {
          setInput(v);
          setError(null);
        }}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        placeholder="01 97 00 00 00"
        hint="Nous t’envoyons un code par SMS. Pas de mot de passe à retenir."
        error={error}
        returnKeyType="send"
        onSubmitEditing={submit}
      />
      <Button title="Recevoir mon code" onPress={submit} loading={busy} disabled={!input.trim()} />
      {error && !busy && null}
      <Body small muted>En continuant, tu acceptes que ton numéro soit utilisé pour te connecter et te mettre en relation avec d’autres membres.</Body>
    </Screen>
  );
}
