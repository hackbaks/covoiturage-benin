'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, TextField } from '@/components/ui/controls';
import { Banner, Screen } from '@/components/ui/kit';
import { QueryView } from '@/components/ui/QueryView';
import type { Me } from '@/lib/api-types';
import { updateMe } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';
import { profileBody } from '@/lib/profile';
import { ME_KEY, useMe } from '@/lib/queries';

function Form({ user }: { user: Me }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [firstName, setFirstName] = useState(user.firstName ?? '');
  const [lastName, setLastName] = useState(user.lastName ?? '');
  const [district, setDistrict] = useState(user.district ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    const check = profileBody({ firstName, lastName, district });
    if (!check.ok) return setError(check.error);
    setBusy(true);
    setError(null);
    try {
      const updated = await updateMe(check.body);
      qc.setQueryData<Me>(ME_KEY, { ...updated, legal: user.legal }); // PATCH /me ne renvoie pas l'état d'acceptation : on le conserve
      router.push('/app/profil');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate>
      <Screen>
        <h1 className="sr-only">Modifier mon profil</h1>
        <TextField label="Prénom" value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={60} autoComplete="given-name" />
        <TextField label="Nom" value={lastName} onChange={(e) => setLastName(e.target.value)} maxLength={60} autoComplete="family-name" />
        <TextField label="Quartier" value={district} onChange={(e) => setDistrict(e.target.value)} maxLength={80} hint="Approximatif : n’indique pas ton adresse exacte." />
        {error ? <Banner>{error}</Banner> : null}
        <Button type="submit" title="Enregistrer" loading={busy} />
      </Screen>
    </form>
  );
}

/** Modification du profil (mêmes champs et mêmes textes que le mobile). */
export function EditProfileForm() {
  const me = useMe();
  return <QueryView query={me}>{(user) => <Form user={user} />}</QueryView>;
}
