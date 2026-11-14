'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { authCall } from '@/lib/client';
import { errorMessage } from '@/lib/errors';
import { safeReturn, savePhone } from '@/lib/login';
import { normalizePhone } from '@/lib/phone';
import { Button, TextField } from '@/components/ui/controls';
import { Body, H1, Screen } from '@/components/ui/kit';

/** Saisie du numéro de téléphone (mêmes textes que l'écran de connexion du mobile). */
export function LoginForm({ retour }: { retour?: string }) {
  const router = useRouter();
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const phone = normalizePhone(input);
    if (!phone) {
      setError('Numéro invalide. Exemple : 01 97 00 00 00');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await authCall('/connexion/code', { phone });
      savePhone(window.sessionStorage, phone);
      const next = safeReturn(retour);
      router.push(next === '/app' ? '/app/connexion/code' : `/app/connexion/code?retour=${encodeURIComponent(next)}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Screen>
        <H1>Tu vas quelque part ?</H1>
        <Body muted>Ne fais pas forcément le trajet seul. Partage ta route entre Porto-Novo, Cotonou et au-delà.</Body>
        <TextField
          label="Numéro de téléphone"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError(null);
          }}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="01 97 00 00 00"
          hint="Nous t’envoyons un code par SMS. Pas de mot de passe à retenir."
          error={error}
        />
        <Button type="submit" title="Recevoir mon code" loading={busy} disabled={!input.trim()} />
        <Body small muted>
          En continuant, tu acceptes que ton numéro soit utilisé pour te connecter et te mettre en relation avec d’autres membres.
        </Body>
      </Screen>
    </form>
  );
}
