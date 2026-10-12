import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { apiClient, listMessages } from '../api';
import type { Message } from '../api/types';
import { API_URL } from '../config';

/** Origine du serveur (sans le préfixe /api/v1) : le chat temps réel est servi sur l'espace de noms /chat. */
export function chatUrl(apiUrl = API_URL): string {
  return `${apiUrl.replace(/\/api\/v\d+\/?$/, '')}/chat`;
}

/** Fusionne sans doublon (un message peut arriver par le temps réel ET par la liste) et trie par date. */
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Messages d'une réservation : temps réel (Socket.IO) quand c'est possible, interrogation régulière sinon.
 * Si la connexion temps réel échoue ou tombe, la liste continue de se mettre à jour toute seule (toutes les 6 s).
 */
export function useChat(bookingId: string) {
  const qc = useQueryClient();
  const [live, setLive] = useState(false);
  const key = ['messages', bookingId];

  const query = useQuery({
    queryKey: key,
    queryFn: async () => mergeMessages(qc.getQueryData<Message[]>(key) ?? [], await listMessages(bookingId)),
    refetchInterval: live ? 30_000 : 6_000,
  });

  useEffect(() => {
    let socket: Socket | null = null;
    let cancelled = false;

    async function connect() {
      if (!(await apiClient().accessToken()) || cancelled) return;
      socket = io(chatUrl(), {
        transports: ['websocket'],
        // Fonction : chaque (re)connexion repart avec le jeton courant, même après un renouvellement.
        auth: (cb) => void apiClient().accessToken().then((token) => cb({ token })),
        reconnectionDelay: 2_000,
        reconnectionDelayMax: 15_000,
      });
      socket.on('connect', () => {
        socket!.emit('join', { bookingId }, (ack: { ok: boolean }) => setLive(!!ack?.ok));
      });
      socket.on('disconnect', () => setLive(false));
      socket.on('connect_error', async () => {
        setLive(false);
        // Jeton probablement expiré : on le renouvelle, la reconnexion automatique réessaiera avec le nouveau.
        await apiClient().refresh().catch(() => undefined);
      });
      socket.on('message', (m: Message & { bookingId?: string }) => {
        if (m.bookingId && m.bookingId !== bookingId) return;
        qc.setQueryData<Message[]>(key, (old) => mergeMessages(old ?? [], [m]));
      });
    }
    void connect();
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  return { ...query, live };
}
