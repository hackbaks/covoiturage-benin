import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { apiErrorMessage, archiveNotification, listNotifications, markNotificationRead, markNotificationUnread } from '../../src/api';
import type { AppNotification } from '../../src/api/types';
import { formatDateTime } from '../../src/lib/datetime';
import { notificationExtraLine, notificationMeta } from '../../src/lib/labels';
import { routeForNotification } from '../../src/lib/notificationRoute';
import { IconCircle } from '../../src/ui/components';
import { Badge, Body, Button, Card, Chips, Empty, PageTitle, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

export const isUnread = (n: AppNotification) => n.readAt === null;

type Filter = 'all' | 'unread';

function Item({ n, onChange }: { n: AppNotification; onChange: () => void }) {
  const meta = notificationMeta(n.type);
  const extra = notificationExtraLine(n.type, n.payload);
  const fail = (e: unknown) => Alert.alert('Action impossible', apiErrorMessage(e));
  const read = useMutation({ mutationFn: () => (isUnread(n) ? markNotificationRead(n.id) : markNotificationUnread(n.id)), onSuccess: onChange, onError: fail });
  const archive = useMutation({ mutationFn: () => archiveNotification(n.id), onSuccess: onChange, onError: fail });

  function open() {
    if (isUnread(n)) read.mutate();
    const target = routeForNotification({ ...n.payload, type: n.type });
    if (target) router.push(target as never);
  }

  return (
    <Card onPress={open} accessibilityLabel={`${isUnread(n) ? 'Non lue : ' : ''}${n.title}. ${n.body}`}>
      <Row wrap>
        <IconCircle name={meta.icon} tint={isUnread(n) ? 'orange' : 'blue'} size={32} />
        <Body small muted>{meta.label}</Body>
        {isUnread(n) ? <Badge text="Non lue" tone="warn" /> : <Badge text="Lue" tone="neutral" />}
        <Body muted small>{formatDateTime(n.createdAt)}</Body>
      </Row>
      <Body style={{ fontWeight: '700' }}>{n.title}</Body>
      {n.body ? <Body>{n.body}</Body> : null}
      {extra ? <Body muted>{extra}</Body> : null}
      <Row>
        <View style={{ flex: 1 }}><Button title={isUnread(n) ? 'Marquer comme lue' : 'Marquer comme non lue'} variant="secondary" onPress={() => read.mutate()} loading={read.isPending} /></View>
        <View style={{ flex: 1 }}><Button title="Archiver" variant="quiet" onPress={() => archive.mutate()} loading={archive.isPending} /></View>
      </Row>
    </Card>
  );
}

/** Centre de notifications : lues / non lues, archivage. Historique conservé 30 jours côté serveur. */
export default function Notifications() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('all');
  const query = useQuery({ queryKey: ['notifications'], queryFn: listNotifications });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['notifications'] });
  return (
    <Screen>
      <PageTitle eyebrow="Compte">Notifications</PageTitle>
      <Chips options={[{ value: 'all' as Filter, label: 'Toutes' }, { value: 'unread' as Filter, label: 'Non lues' }]} value={filter} onChange={setFilter} label="Filtrer les notifications" />
      <Button title="Préférences de notification" variant="secondary" onPress={() => router.push('/notifications/preferences')} />
      <QueryView query={query}>
        {(all) => {
          const items = all.filter((n) => n.archivedAt === null && (filter === 'all' || isUnread(n)));
          return items.length === 0 ? (
            <Empty title={filter === 'unread' ? 'Tout est lu' : 'Aucune notification'} text="Les nouvelles de tes réservations, paiements et trajets apparaissent ici." />
          ) : (
            <View style={{ gap: 12 }}>{items.map((n) => <Item key={n.id} n={n} onChange={refresh} />)}</View>
          );
        }}
      </QueryView>
    </Screen>
  );
}
