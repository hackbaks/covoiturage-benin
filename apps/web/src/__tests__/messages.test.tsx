import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Message } from '@/lib/api-types';
import { CHAT_POLL_MS, mergeMessages } from '@/lib/chat';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/messages/[bookingId]/page';
import { Chat } from '@/components/chat/Chat';

const msg = (over: Partial<Message> = {}): Message => ({ id: 'm1', senderId: 'u1', body: 'Bonjour', predefinedKey: null, createdAt: '2030-01-01T07:00:00.000Z', ...over });
const render = (messages?: Message[]) => {
  const qc = new QueryClient();
  qc.setQueryData(['me'], { id: 'u1' });
  qc.setQueryData(['quick-messages'], [{ key: 'ON_MY_WAY', text: 'Je suis en route' }]);
  if (messages) qc.setQueryData(['messages', 'b1'], messages);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><Chat bookingId="b1" /></QueryClientProvider>);
};

describe('Messages d’une réservation', () => {
  it('distingue mes messages de ceux de l’autre et ne propose de signaler que ceux de l’autre', () => {
    const html = render([msg(), msg({ id: 'm2', senderId: 'u2', body: 'Salut', createdAt: '2030-01-01T07:05:00.000Z' })]);
    expect(html).toContain('ui-chat__msg ui-chat__msg--mine');
    expect(html).toContain('Bonjour');
    expect(html).toContain('Salut');
    expect(html.match(/Signaler ce message/g)?.length).toBe(2); // 1 bouton + le titre de la confirmation
    expect(html.indexOf('Bonjour')).toBeLessThan(html.indexOf('Salut'));
  });

  it('rappelle que les numéros sont masqués, propose les messages rapides et l’envoi', () => {
    const html = render([]);
    for (const s of ['les numéros de téléphone écrits sont masqués', '(mise à jour automatique)', 'Aucun message. Dis bonjour', 'Je suis en route', 'Écrire un message', 'Envoyer']) expect(html).toContain(s);
    expect(html).toContain('maxLength="500"');
  });

  it('fusionne sans doublon, dans l’ordre des dates', () => {
    const a = msg({ id: 'a', createdAt: '2030-01-01T07:10:00.000Z' });
    const b = msg({ id: 'b', createdAt: '2030-01-01T07:00:00.000Z' });
    expect(mergeMessages([a], [b, a]).map((m) => m.id)).toEqual(['b', 'a']);
    expect(mergeMessages([], [])).toEqual([]);
  });

  it('interroge toutes les 6 secondes (pas de connexion directe du navigateur à l’API)', () => {
    expect(CHAT_POLL_MS).toBe(6000);
  });

  it('la page existe et se rend', async () => {
    expect(pageExists('/app/messages/b1')).toBe(true);
    expect(await Page({ params: Promise.resolve({ bookingId: 'b1' }) })).toBeTruthy();
  });
});
