'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { authCall } from '@/lib/client';
import { ApiError, errorMessage } from '@/lib/errors';
import { clearPhone, onlyCodeDigits, readPhone, RESEND_SECONDS, safeReturn } from '@/lib/login';
import { maskPhone } from '@/lib/phone';
import { Button, TextField } from '@/components/ui/controls';
import { Body, H1, Screen } from '@/components/ui/kit';

/** Saisie du code reçu par SMS : validation automatique au 6e chiffre, renvoi possible après 45 s (comme le mobile). */
export function CodeForm({ retour }: { retour?: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_SECONDS);

  useEffect(() => {
    const stored = readPhone(window.sessionStorage);
    setPhone(stored);
    if (!stored) router.replace('/app/connexion'); // onglet rouvert : le numéro est perdu, on le redemande
  }, [router]);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const verify = useCallback(
    async (value: string) => {
      if (!phone || value.length !== 6 || busy) return;
      setBusy(true);
      setError(null);
      try {
        await authCall('/connexion/verifier', { phone, code: value });
        clearPhone(window.sessionStorage);
        router.replace(safeReturn(retour));
        router.refresh();
      } catch (err) {
        setError(err instanceof ApiError && err.status === 401 ? 'Code invalide ou expiré.' : errorMessage(err));
        setCode('');
        setBusy(false);
      }
    },
    [phone, busy, retour, router],
  );

  async function resend() {
    if (!phone || wait > 0) return;
    setError(null);
    try {
      await authCall('/connexion/code', { phone });
      setWait(RESEND_SECONDS);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void verify(code);
  }

  if (!phone) return <Screen><Body muted>Chargement…</Body></Screen>;

  return (
    <form onSubmit={submit} noValidate>
      <Screen>
        <H1>Entre ton code</H1>
        <Body muted>Code à 6 chiffres envoyé au {maskPhone(phone)}.</Body>
        <TextField
          label="Code reçu par SMS"
          value={code}
          onChange={(e) => {
            const digits = onlyCodeDigits(e.target.value);
            setCode(digits);
            setError(null);
            if (digits.length === 6) void verify(digits); // validation automatique à la saisie du 6e chiffre
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={9}
          autoFocus
          error={error}
        />
        <Button type="submit" title="Valider" loading={busy} disabled={code.length !== 6} />
        <Button title={wait > 0 ? `Renvoyer le code (${wait} s)` : 'Renvoyer le code'} variant="secondary" onClick={resend} disabled={wait > 0} />
        <Button title="Changer de numéro" variant="secondary" onClick={() => router.back()} />
      </Screen>
    </form>
  );
}
