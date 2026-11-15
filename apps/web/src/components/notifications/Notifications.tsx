'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Button, ButtonLink, Chips } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, Empty, H1, Row, Screen } from '@/components/ui/kit';
import type { AppNotification } from '@/lib/api-types';
import { formatDateTime } from '@/lib/datetime';
import { archiveNotification, listNotifications, markNotificationRead, markNotificationUnread } from '@/lib/endpoints-pending';
import { errorMessage } from '@/lib/errors';
import { routeForNotification } from '@/lib/notification-route';
import { isUnread, visibleNotifications } from '@/lib/notifications';

type Filter = 'all' | 'unread';

function Item({ n, onChange, onError }: { n: AppNotification; onChange: () => void; onError: (m: string) => void }) {
  const fail = (e: unknown) => onError(errorMessage(e));
  const read = useMutation({ mutationFn: () => (isUnread(n) ? markNotificationRead(n.id) : markNotificationUnread(n.id)), onSuccess: onChange, onError: fail });
  const archive = useMutation({ mutationFn: () => archiveNotification(n.id), onSuccess: onChange, onError: fail });
  const target = routeForNotification({ ...n.payload, type: n.type });
  const content = (
    <>
      <Row wrap>
        {isUnread(n) ? <Badge text="Non lue" tone="warn" /> : <Badge text="Lue" tone="neutral" />}
        <Body muted small>
          {formatDateTime(n.createdAt)}
        </Body>
      </Row>
      <Body>
        <strong>{n.title}</strong>
      </Body>
      {n.body ? <Body>{n.body}</Body> : null}
    </>
  );
  return (
    <Card as="article">
      {target ? (
        <Link href={target} className="ui-tripcard" aria-label={`${isUnread(n) ? 'Non lue : ' : ''}${n.title}. ${n.body}`} onClick={() => isUnread(n) && read.mutate()}>
          {content}
        </Link>
      ) : (
        content
      )}
      <Row wrap>
        <Button title={isUnread(n) ? 'Marquer comme lue' : 'Marquer comme non lue'} variant="secondary" onClick={() => read.mutate()} loading={read.isPending} />
        <Button title="Archiver" variant="quiet" onClick={() => archive.mutate()} loading={archive.isPending} />
      </Row>
    </Card>
  );
}

/** Centre de notifications : lues / non lues, archivage (jumeau de app/notifications/index.tsx). Historique conservé 30 jours côté serveur. */
export function Notifications() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['notifications'], queryFn: listNotifications });
  const refresh = () => {
    setError(null);
    void qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  return (
    <Screen>
      <H1>Notifications</H1>
      <Chips options={[{ value: 'all' as Filter, label: 'Toutes' }, { value: 'unread' as Filter, label: 'Non lues' }]} value={filter} onChange={setFilter} label="Filtrer les notifications" />
      <ButtonLink href="/app/notifications/preferences" title="Préférences de notification" variant="secondary" />
      {error ? <Banner>{error}</Banner> : null}
      <QueryView query={query}>
        {(all) => {
          const items = visibleNotifications(all, filter);
          return items.length === 0 ? (
            <Empty title={filter === 'unread' ? 'Tout est lu' : 'Aucune notification'} text="Les nouvelles de tes réservations, paiements et trajets apparaissent ici." />
          ) : (
            <section className="ui-screen" aria-label="Notifications">
              {items.map((n) => (
                <Item key={n.id} n={n} onChange={refresh} onError={setError} />
              ))}
            </section>
          );
        }}
      </QueryView>
    </Screen>
  );
}
