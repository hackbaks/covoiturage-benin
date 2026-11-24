'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Confirm } from '@/components/ui/Confirm';
import { Ban, Bell, Download, FileText, Flag, LifeBuoy, LogOut, ReceiptText, ScrollText, ShieldCheck, Star, Trash2, UserPen } from 'lucide-react';
import { Button, ButtonLink, MenuItem, MenuList } from '@/components/ui/controls';
import { Badge, Banner, Body, Card, H1, H2, Loading, Row, Screen } from '@/components/ui/kit';
import { downloadJson } from '@/lib/download';
import { deleteAccount, exportMyData, getReputation } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';
import { displayName, formatRating } from '@/lib/format';
import { IDENTITY_LABELS, identityTone } from '@/lib/labels';
import { formatPhone } from '@/lib/phone';
import { useMe } from '@/lib/queries';
import { signOut } from '@/lib/session-actions';

/** Profil : mêmes blocs et mêmes textes que l'onglet Profil du mobile. */
export function ProfileView() {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const user = me.data;
  const rep = useQuery({ queryKey: ['reputation', user?.id], queryFn: () => getReputation(user!.id), enabled: !!user });
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const logout = () => signOut(qc, (path) => router.replace(path));

  const [exporting, setExporting] = useState(false);
  async function exportData() {
    setExporting(true);
    setError(null);
    try {
      downloadJson('mes-donnees.json', await exportMyData());
    } catch (e) {
      setError(`Export impossible. ${errorMessage(e)}`);
    } finally {
      setExporting(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      setConfirming(false);
      await logout();
    } catch (e) {
      setConfirming(false);
      setError(`Suppression impossible. ${errorMessage(e)}`);
    } finally {
      setBusy(false);
    }
  }

  if (me.isPending) return <Loading />;
  if (me.isError) return <Banner>{errorMessage(me.error)}</Banner>;

  const identity = user?.identityStatus ?? 'NONE';
  return (
    <Screen>
      <H1>{displayName(user)}</H1>
      <Body muted>{user ? formatPhone(user.phone) : ''}</Body>

      <Card>
        <H2>Ma réputation</H2>
        <Body>{formatRating(rep.data?.rating, rep.data?.ratingCount ?? 0)}</Body>
        {rep.data ? (
          <Body muted small>
            {rep.data.completedTripsAsDriver} trajet(s) comme conducteur · {rep.data.completedTripsAsPassenger} comme passager
          </Body>
        ) : null}
      </Card>

      <Card>
        <Row wrap>
          <H2>Identité</H2>
          <Badge text={IDENTITY_LABELS[identity]} tone={identityTone(identity)} />
        </Row>
        <ButtonLink href="/app/identite" title={identity === 'VERIFIED' ? 'Voir ma vérification' : 'Vérifier mon identité'} variant="secondary" />
      </Card>

      <MenuList label="Mon compte">
        {user ? <MenuItem href={`/app/evaluations/${user.id}`} title="Mes évaluations" icon={Star} /> : null}
        <MenuItem href="/app/notifications" title="Notifications" icon={Bell} />
        <MenuItem href="/app/transactions" title="Transactions" icon={ReceiptText} />
        <MenuItem href="/app/incidents" title="Mes signalements" icon={Flag} />
        <MenuItem href="/app/profil/modifier" title="Modifier mon profil" icon={UserPen} />
        <MenuItem href="/app/bloques" title="Personnes bloquées" icon={Ban} />
      </MenuList>

      <MenuList label="Informations légales">
        <MenuItem href="/app/legal/TERMS" title="Conditions d’utilisation" icon={FileText} />
        <MenuItem href="/app/legal/PRIVACY" title="Politique de confidentialité" icon={ShieldCheck} />
        <MenuItem href="/app/legal/DRIVER_CHARTER" title="Charte du conducteur" icon={ScrollText} />
      </MenuList>

      <ButtonLink href="/app/urgence" title="Urgence" variant="danger" icon={LifeBuoy} />
      {error ? <Banner>{error}</Banner> : null}
      <Button title="Télécharger mes données" variant="secondary" icon={Download} loading={exporting} onClick={() => void exportData()} />
      <Button title="Se déconnecter" variant="secondary" icon={LogOut} onClick={() => void logout()} />
      <Button title="Supprimer mon compte" variant="danger" icon={Trash2} onClick={() => setConfirming(true)} />

      <Confirm open={confirming} title="Supprimer mon compte ?" confirmLabel="Supprimer définitivement" danger busy={busy} onConfirm={() => void remove()} onCancel={() => setConfirming(false)}>
        Tes données personnelles et tes documents sont effacés définitivement. Tu dois d’abord annuler tes trajets et réservations à venir.
      </Confirm>
    </Screen>
  );
}
