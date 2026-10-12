import { router } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, updateMe } from '../src/api';
import { useAuth } from '../src/auth/store';
import { Banner, Button, Screen, TextField } from '../src/ui/kit';

export default function EditProfile() {
  const { user, setUser } = useAuth();
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [district, setDistrict] = useState(user?.district ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!firstName.trim()) return setError('Le prénom est obligatoire.');
    setBusy(true);
    setError(null);
    try {
      const updated = await updateMe({ firstName: firstName.trim(), lastName: lastName.trim() || undefined, district: district.trim() || undefined });
      setUser({ ...updated, legal: user?.legal }); // PATCH /me ne renvoie pas l'état d'acceptation : on le conserve
      router.back();
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <TextField label="Prénom" value={firstName} onChangeText={setFirstName} maxLength={60} />
      <TextField label="Nom" value={lastName} onChangeText={setLastName} maxLength={60} />
      <TextField label="Quartier" value={district} onChangeText={setDistrict} maxLength={80} hint="Approximatif : n’indique pas ton adresse exacte." />
      {error && <Banner>{error}</Banner>}
      <Button title="Enregistrer" onPress={save} loading={busy} />
    </Screen>
  );
}
