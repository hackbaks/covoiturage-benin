import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { apiErrorMessage, httpStatus, requestOtp } from '../../src/api';
import { useAuth } from '../../src/auth/store';
import { maskPhone } from '../../src/lib/phone';
import { Body, Button, H1, Screen, TextField } from '../../src/ui/kit';

const RESEND_SECONDS = 45;

export default function Code() {
  const { phone } = useLocalSearchParams<{ phone: string }>();
  const signIn = useAuth((s) => s.signIn);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function verify(value = code) {
    if (!phone || value.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(phone, value);
      // La redirection est automatique : la navigation protégée bascule selon l'état de connexion.
    } catch (e) {
      setError(httpStatus(e) === 401 ? 'Code invalide ou expiré.' : apiErrorMessage(e));
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!phone || wait > 0) return;
    setError(null);
    try {
      await requestOtp(phone);
      setWait(RESEND_SECONDS);
    } catch (e) {
      setError(apiErrorMessage(e));
    }
  }

  return (
    <Screen>
      <H1>Entre ton code</H1>
      <Body muted>Code à 6 chiffres envoyé au {phone ? maskPhone(phone) : 'numéro saisi'}.</Body>
      <TextField
        label="Code reçu par SMS"
        value={code}
        onChangeText={(v) => {
          const digits = v.replace(/\D/g, '').slice(0, 6);
          setCode(digits);
          setError(null);
          if (digits.length === 6) void verify(digits); // validation automatique à la saisie du 6e chiffre
        }}
        keyboardType="number-pad"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        maxLength={6}
        autoFocus
        error={error}
      />
      <Button title="Valider" onPress={() => verify()} loading={busy} disabled={code.length !== 6} />
      <Button title={wait > 0 ? `Renvoyer le code (${wait} s)` : 'Renvoyer le code'} variant="secondary" onPress={resend} disabled={wait > 0} />
      <Button title="Changer de numéro" variant="secondary" onPress={() => router.back()} />
    </Screen>
  );
}
