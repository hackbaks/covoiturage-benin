import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert } from 'react-native';
import { apiErrorMessage, deleteAccount, getReputation } from '../../src/api';
import { useAuth } from '../../src/auth/store';
import { displayName, formatRating } from '../../src/lib/format';
import { IDENTITY_LABELS, identityTone } from '../../src/lib/labels';
import { formatPhone } from '../../src/lib/phone';
import { Avatar } from '../../src/ui/Avatar';
import { Eyebrow } from '../../src/ui/Eyebrow';
import { Badge, Body, Button, Card, H1, H2, Row, Screen } from '../../src/ui/kit';
import { View } from 'react-native';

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
      <Row gap={16}>
        <Avatar name={[user?.firstName, user?.lastName].filter(Boolean).join(" ")} size={64} />
        <View style={{ flex: 1, gap: 4 }}>
          <Eyebrow>Compte</Eyebrow>
          <H1>{displayName(user)}</H1>
          <Body muted>{user ? formatPhone(user.phone) : ''}</Body>
        </View>
      </Row>

      <Card>
        <H2>Ma réputation</H2>
        <Body>{formatRating(rep.data?.rating, rep.data?.ratingCount ?? 0)}</Body>
        {rep.data && (
          <Body muted small>
            {rep.data.completedTripsAsDriver} trajet(s) comme conducteur · {rep.data.completedTripsAsPassenger} comme passager
          </Body>
        )}
      </Card>

      <Card>
        <Row wrap>
          <H2>Identité</H2>
          <Badge text={IDENTITY_LABELS[user?.identityStatus ?? 'NONE']} tone={identityTone(user?.identityStatus ?? 'NONE')} />
        </Row>
        <Button title={user?.identityVerified ? 'Voir ma vérification' : 'Vérifier mon identité'} variant="secondary" onPress={() => router.push('/identity')} />
      </Card>
      <Button title="Mes évaluations" variant="secondary" onPress={() => user && router.push({ pathname: '/ratings/[userId]', params: { userId: user.id } })} />
      <Button title="Notifications" variant="secondary" onPress={() => router.push('/notifications')} />
      <Button title="Transactions" variant="secondary" onPress={() => router.push('/transactions')} />
      <Button title="Mes signalements" variant="secondary" onPress={() => router.push('/incident')} />
      <Button title="Mon pays" variant="secondary" onPress={() => router.push('/country')} />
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
