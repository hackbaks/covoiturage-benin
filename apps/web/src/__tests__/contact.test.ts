import { describe, expect, it, vi } from 'vitest';
import { contactError, sendContact } from '@/lib/contact';

const ok = { name: 'Awa', contact: 'awa@exemple.bj', topic: 'question', message: 'Bonjour, une question sur mon trajet.' };
const same = { origin: 'https://app.exemple.bj', host: 'app.exemple.bj' };

describe('formulaire de contact', () => {
  it('valide les champs avec des messages clairs', () => {
    expect(contactError(ok)).toBeNull();
    expect(contactError({ ...ok, name: 'A' })).toContain('nom');
    expect(contactError({ ...ok, contact: '' })).toContain('répondre');
    expect(contactError({ ...ok, topic: 'x' })).toContain('sujet');
    expect(contactError({ ...ok, message: 'court' })).toContain('trop court');
    expect(contactError({ ...ok, message: 'x'.repeat(2001) })).toContain('trop long');
  });

  it('transmet à l’API avec l’IP du visiteur et renvoie le succès', async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ sent: true }), { status: 202 }));
    expect(await sendContact({ ...ok, ...same, clientIp: '41.138.0.7' }, f)).toEqual({ ok: true });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toMatch(/\/contact$/);
    expect((init as RequestInit).headers).toMatchObject({ 'X-Forwarded-For': '41.138.0.7' });
    expect(JSON.parse(String((init as RequestInit).body))).toMatchObject({ name: 'Awa', topic: 'question' });
  });

  it('refuse une autre origine et un message invalide sans appeler l’API', async () => {
    const f = vi.fn();
    expect(await sendContact({ ...ok, origin: 'https://autre.example', host: 'app.exemple.bj' }, f)).toMatchObject({ ok: false, status: 403 });
    expect(await sendContact({ ...ok, ...same, message: 'court' }, f)).toMatchObject({ ok: false, status: 400 });
    expect(f).not.toHaveBeenCalled();
  });

  it('explique une limite atteinte (429), une indisponibilité (503) et une coupure réseau', async () => {
    expect(await sendContact({ ...ok, ...same }, vi.fn().mockResolvedValue(new Response('{}', { status: 429 })))).toMatchObject({ ok: false, status: 429, message: expect.stringContaining('Trop de messages') });
    expect(await sendContact({ ...ok, ...same }, vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Le formulaire de contact n\'est pas disponible pour le moment.' }), { status: 503 })))).toMatchObject({ ok: false, status: 503 });
    expect(await sendContact({ ...ok, ...same }, vi.fn().mockRejectedValue(new Error('x')))).toMatchObject({ ok: false, status: 503 });
  });

  it('un robot (champ piège rempli) est transmis tel quel à l’API, qui ne fait rien', async () => {
    const f = vi.fn().mockResolvedValue(new Response('{"sent":true}', { status: 202 }));
    await sendContact({ ...ok, ...same, website: 'http://spam.test' }, f);
    expect(JSON.parse(String((f.mock.calls[0][1] as RequestInit).body)).website).toBe('http://spam.test');
  });
});
