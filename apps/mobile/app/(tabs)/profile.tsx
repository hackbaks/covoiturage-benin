import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Alert, Share } from 'react-native';
import { apiErrorMessage, deleteAccount, exportMyData, getReputation } from '../../src/api';
import { useAuth } from '../../src/auth/store';
import { displayName, formatRating } from '../../src/lib/format';
import { IDENTITY_LABELS, identityTone } from '../../src/lib/labels';
import { formatPhone } from '../../src/lib/phone';
import { Ban, Bell, Download, FileText, Flag, LifeBuoy, LogOut, ReceiptText, ScrollText, ShieldCheck, Star, Trash2, UserPen } from 'lucide-react-native';
import { Badge, Body, Button, Card, H1, H2, MenuItem, MenuList, Row, Screen } from '../../src/ui/kit';

export default function Profile() {
  const { user, signOut } = useAuth();
  const rep = useQuery({ queryKey: ['reputation', user?.id], queryFn: () => getReputation(user!.id), enabled: !!user });

  /** Droit d'accès : le JSON est proposé au partage du système (enregistrer, envoyer par e-mail…). */
  function exportData() {
    exportMyData().then(
      (d) => Share.share({ title: 'mes-donnees.json', message: JSON.stringify(d, null, 2) }),
      (e) => Alert.alert('Export impossible', apiErrorMessage(e)),
    );
  }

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

      <Card>
        <Row wrap>
          <H2>Identité</H2>
          <Badge text={IDENTITY_LABELS[user?.identityStatus ?? 'NONE']} tone={identityTone(user?.identityStatus ?? 'NONE')} />
        </Row>
        <Button title={user?.identityVerified ? 'Voir ma vérification' : 'Vérifier mon identité'} variant="secondary" onPress={() => router.push('/identity')} />
      </Card>
      <MenuList>
        <MenuItem icon={Star} title="Mes évaluations" onPress={() => user && router.push({ pathname: '/ratings/[userId]', params: { userId: user.id } })} />
        <MenuItem icon={Bell} title="Notifications" onPress={() => router.push('/notifications')} />
        <MenuItem icon={ReceiptText} title="Transactions" onPress={() => router.push('/transactions')} />
        <MenuItem icon={Flag} title="Mes signalements" onPress={() => router.push('/incident')} />
        <MenuItem icon={UserPen} title="Modifier mon profil" onPress={() => router.push('/edit-profile')} />
        <MenuItem icon={Ban} title="Personnes bloquées" last onPress={() => router.push('/blocked')} />
      </MenuList>
      <MenuList>
        <MenuItem icon={FileText} title="Conditions d’utilisation" onPress={() => router.push('/legal/TERMS')} />
        <MenuItem icon={ShieldCheck} title="Politique de confidentialité" onPress={() => router.push('/legal/PRIVACY')} />
        <MenuItem icon={ScrollText} title="Charte du conducteur" last onPress={() => router.push('/legal/DRIVER_CHARTER')} />
      </MenuList>
      <Button title="Urgence" variant="danger" icon={LifeBuoy} onPress={() => router.push('/sos')} />
      <Button title="Télécharger mes données" variant="secondary" icon={Download} onPress={exportData} />
      <Button title="Se déconnecter" variant="secondary" icon={LogOut} onPress={() => void signOut()} />
      <Button title="Supprimer mon compte" variant="danger" icon={Trash2} onPress={confirmDelete} />
    </Screen>
  );
}
