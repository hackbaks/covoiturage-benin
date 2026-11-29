'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { BrandHeader } from '@/components/BrandHeader';
import { Button, ButtonLink, TextField } from '@/components/ui/controls';
import { CheckRow } from '@/components/ui/CheckRow';
import { Banner, Body, H1, Row, Screen } from '@/components/ui/kit';
import { acceptLegal, getLegalTexts, getMe, updateMe } from '@/lib/endpoints';
import { ApiError, errorMessage } from '@/lib/errors';
import { checkOnboarding } from '@/lib/onboarding';
import { ME_KEY, useMe } from '@/lib/queries';

/** Première connexion : prénom (visible des autres membres), acceptation des conditions et de la confidentialité. */
export function OnboardingForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const texts = useQuery({ queryKey: ['legal-texts'], queryFn: getLegalTexts });
  const user = me.data;
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [district, setDistrict] = useState(user?.district ?? '');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const check = checkOnboarding({ firstName, lastName, district }, consent, texts.data);
    if (!check.ok) return setError(check.error);
    setBusy(true);
    setError(null);
    try {
      await updateMe(check.body);
      for (const text of check.texts) await acceptLegal(text.document, text.version);
      qc.setQueryData(ME_KEY, await getMe());
      router.replace('/app'); // la garde ne renvoie plus ici : le profil est complet
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) void qc.invalidateQueries({ queryKey: ['legal-texts'] }); // textes mis à jour : relire
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <Screen>
        <BrandHeader />
        <H1>Fais connaissance</H1>
        <Body muted>Les autres membres verront ton prénom, jamais ton numéro de téléphone.</Body>
        <TextField label="Prénom" value={firstName} onChange={(e) => setFirstName(e.target.value)} autoComplete="given-name" maxLength={60} />
        <TextField label="Nom (facultatif)" value={lastName} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" maxLength={60} />
        <TextField label="Quartier (facultatif)" value={district} onChange={(e) => setDistrict(e.target.value)} hint="Approximatif : n’indique pas ton adresse exacte." maxLength={80} />

        <Row wrap>
          <ButtonLink href="/app/legal/TERMS" title="Lire les conditions" variant="secondary" />
          <ButtonLink href="/app/legal/PRIVACY" title="Lire la politique de confidentialité" variant="secondary" />
        </Row>
        <CheckRow checked={consent} onChange={setConsent}>
          J’ai 18 ans ou plus. J’ai lu et j’accepte les conditions d’utilisation et la politique de confidentialité. Je peux supprimer mon compte à tout moment.
        </CheckRow>

        {error ? <Banner>{error}</Banner> : null}
        <Button type="submit" title="Continuer" loading={busy} />
      </Screen>
    </form>
  );
}
