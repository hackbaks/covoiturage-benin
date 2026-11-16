'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Confirm } from '@/components/ui/Confirm';
import { Button } from '@/components/ui/controls';
import { Banner, Body, Loading, Screen } from '@/components/ui/kit';
import type { Message } from '@/lib/api-types';
import { CHAT_POLL_MS, mergeMessages } from '@/lib/chat';
import { formatTime } from '@/lib/datetime';
import { listMessages, quickMessages, reportMessage, sendMessage } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';
import { useMe } from '@/lib/queries';

/** Messages d'une réservation (jumeau de app/chat/[bookingId].tsx), mis à jour toutes les 6 s tant que l'onglet est visible. */
export function Chat({ bookingId }: { bookingId: string }) {
  const qc = useQueryClient();
  const me = useMe().data?.id;
  const key = ['messages', bookingId];
  const chat = useQuery({
    queryKey: key,
    queryFn: async () => mergeMessages(qc.getQueryData<Message[]>(key) ?? [], await listMessages(bookingId)),
    refetchInterval: CHAT_POLL_MS,
  });
  const quick = useQuery({ queryKey: ['quick-messages'], queryFn: quickMessages, staleTime: 3_600_000 });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toReport, setToReport] = useState<Message | null>(null);
  const [notice, setNotice] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const messages = chat.data ?? [];

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'end' });
  }, [messages.length]);

  async function send(payload: { body?: string; predefinedKey?: string }) {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const m = await sendMessage(bookingId, payload);
      qc.setQueryData<Message[]>(key, (old) => mergeMessages(old ?? [], [m]));
      setText('');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  async function report() {
    if (!toReport) return;
    const id = toReport.id;
    setToReport(null);
    try {
      await reportMessage(id, 'Message inapproprié');
      setNotice({ tone: 'good', text: 'Merci, le message a été signalé.' });
    } catch (e) {
      setNotice({ tone: 'bad', text: errorMessage(e) });
    }
  }

  return (
    <Screen>
      <h1 className="sr-only">Messages</h1>
      <Body small muted>
        Les échanges restent dans l’application : les numéros de téléphone écrits sont masqués. (mise à jour automatique)
      </Body>
      {chat.isPending ? <Loading /> : null}
      {chat.isError && !chat.data ? <Banner>{errorMessage(chat.error)}</Banner> : null}
      {notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}
      {!chat.isPending ? (
        <ul className="ui-chat" aria-label="Messages" aria-live="polite">
          {messages.length === 0 ? <li className="ui-chat__empty">Aucun message. Dis bonjour</li> : null}
          {messages.map((m) => {
            const mine = m.senderId === me;
            return (
              <li key={m.id} className={mine ? 'ui-chat__msg ui-chat__msg--mine' : 'ui-chat__msg'}>
                <span className="ui-chat__body">{m.body}</span>
                <span className="ui-chat__meta">
                  {formatTime(m.createdAt)}
                  {!mine ? (
                    <button type="button" className="ui-linkbutton" onClick={() => setToReport(m)}>
                      Signaler ce message
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
          <li ref={end as never} aria-hidden="true" />
        </ul>
      ) : null}

      <div className="ui-chat__composer">
        {error ? <Banner>{error}</Banner> : null}
        {(quick.data ?? []).length > 0 ? (
          <div className="ui-chips" role="group" aria-label="Messages rapides">
            {(quick.data ?? []).map((q) => (
              <button key={q.key} type="button" className="ui-chip" onClick={() => void send({ predefinedKey: q.key })} disabled={sending}>
                {q.text}
              </button>
            ))}
          </div>
        ) : null}
        <form
          className="ui-screen"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (text.trim()) void send({ body: text });
          }}
        >
          <div className="ui-field">
            <label htmlFor="chat-message" className="ui-field__label">
              Message
            </label>
            <textarea id="chat-message" className="ui-input ui-textarea" rows={2} maxLength={500} placeholder="Écrire un message" value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <Button title="Envoyer" type="submit" loading={sending} disabled={!text.trim()} />
        </form>
      </div>

      <Confirm open={toReport !== null} title="Signaler ce message ?" confirmLabel="Signaler" danger onConfirm={() => void report()} onCancel={() => setToReport(null)}>
        L’équipe de modération l’examinera.
      </Confirm>
    </Screen>
  );
}
