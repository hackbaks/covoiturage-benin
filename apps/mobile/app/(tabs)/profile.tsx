import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { apiErrorMessage, deleteAccount, getReputation } from '../../src/api';
import { useAuth } from '../../src/auth/store';
import { displayName, formatRating } from '../../src/lib/format';
import { formatPhone } from '../../src/lib/phone';
import { Body, Button, Card, H1, H2, Screen } from '../../src/ui/kit';

export default function Profile() {
  const { user, signOut } = useAuth();
  const rep = useQuery({ queryKey: ['reputation', user?.id], queryFn: () => getReputation(user!.id), enabled: !!user });

  function confirmDelete() {
    Alert.alert(
      'Supprimer mon compte ?',
      'Tes données personnelles et tes documents sont effacés définitivement. Tu dois d’abord annuler tes trajets et réservations à venir.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer définitivement',
          style: 'destructive',
          onPress: () => deleteAccount().then(() => signOut(), (e) => Alert.alert('Suppression impossible', apiErrorMessage(e))),
        },
      ],
    );
  }

  return (
    <Screen>
      <H1>{displayName(user)}</H1>
      <Body muted>{user ? formatPhone(user.phone) : ''}</Body>

      <Card>
        <H2>Ma réputation</H2>
        <Body>{formatRating(rep.data?.rating, rep.data?.ratingCount ?? 0)}</Body>
        {rep.data && (
          <Body muted small>
            {rep.data.completedTripsAsDriver} trajet(s) comme conducteur · {rep.data.completedTripsAsPassenger} comme passager
          </Body>
        )}
      </Card>

      <Button title="Modifier mon profil" variant="secondary" onPress={() => router.push('/edit-profile')} />
      <Button title="Personnes bloquées" variant="secondary" onPress={() => router.push('/blocked')} />
      <Button title="Conditions d’utilisation" variant="secondary" onPress={() => router.push('/legal/TERMS')} />
      <Button title="Politique de confidentialité" variant="secondary" onPress={() => router.push('/legal/PRIVACY')} />
      <Button title="Charte du conducteur" variant="secondary" onPress={() => router.push('/legal/DRIVER_CHARTER')} />
      <Button title="🆘 Urgence" variant="danger" onPress={() => router.push('/sos')} />
      <Button title="Se déconnecter" variant="secondary" onPress={() => void signOut()} />
      <Button title="Supprimer mon compte" variant="danger" onPress={confirmDelete} />
    </Screen>
  );
}
