import { EMAIL_FOOTER, RESEND_URL, ResendEmailProvider } from './resend-email.provider';

const ok = () => Promise.resolve({ ok: true, status: 200, json: async () => ({ id: 'e1' }) });

describe('ResendEmailProvider', () => {
  it('envoie un POST authentifié avec expéditeur, destinataire, objet et texte', async () => {
    const fetchMock = jest.fn((_url: string, _init: { method: string; headers: Record<string, string>; body: string }) => ok());
    const provider = new ResendEmailProvider('re_cle', 'Covoiturage <no-reply@covoiturage.bj>', fetchMock as never);
    await provider.send('awa@exemple.bj', 'Réservation acceptée', 'Koffi a accepté.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(RESEND_URL);
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer re_cle');
    expect(init.headers['User-Agent']).toBeTruthy(); // exigé par Resend (403 sinon)
    expect(init.headers['Idempotency-Key']).toBeUndefined();
    expect(JSON.parse(init.body)).toEqual({ from: 'Covoiturage <no-reply@covoiturage.bj>', to: ['awa@exemple.bj'], subject: 'Réservation acceptée', text: `Koffi a accepté.${EMAIL_FOOTER}` });
  });

  it('transmet la clé d’idempotence pour qu’un réessai ne duplique pas l’e-mail', async () => {
    const fetchMock = jest.fn((_url: string, _init: { headers: Record<string, string> }) => ok());
    const provider = new ResendEmailProvider('k', 'a@b.bj', fetchMock as never);
    await provider.send('x@y.bj', 's', 't', 'notification-abc');
    expect(fetchMock.mock.calls[0][1].headers['Idempotency-Key']).toBe('notification-abc');
    await provider.send('x@y.bj', 's', 't', 'x'.repeat(257)); // trop longue : omise plutôt que refusée
    expect(fetchMock.mock.calls[1][1].headers['Idempotency-Key']).toBeUndefined();
  });

  it('lève une erreur sur un refus, sans révéler l’adresse ni la clé', async () => {
    const provider = new ResendEmailProvider('re_secret', 'a@b.bj', (() => Promise.resolve({ ok: false, status: 422, json: async () => ({ message: 'awa@exemple.bj invalide' }) })) as never);
    const error = await provider.send('awa@exemple.bj', 's', 't').catch((e: Error) => e);
    expect((error as Error).message).toBe("Resend a refusé l'envoi (HTTP 422)");
    expect((error as Error).message).not.toContain('awa@');
    expect((error as Error).message).not.toContain('re_secret');
  });

  it('lève une erreur sur une limite de débit (429) ou une panne (500) pour que la livraison soit réessayée', async () => {
    for (const status of [429, 500, 503]) {
      const provider = new ResendEmailProvider('k', 'a@b.bj', (() => Promise.resolve({ ok: false, status, json: async () => ({}) })) as never);
      await expect(provider.send('x@y.bj', 's', 't')).rejects.toThrow(`HTTP ${status}`);
    }
  });

  it('abandonne si Resend ne répond pas dans le délai', async () => {
    const hang = ((_url: string, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))) as never;
    const provider = new ResendEmailProvider('k', 'a@b.bj', hang, 20);
    await expect(provider.send('x@y.bj', 's', 't')).rejects.toThrow("n'a pas répondu");
  });

  it('propage une panne réseau', async () => {
    const provider = new ResendEmailProvider('k', 'a@b.bj', (() => Promise.reject(new Error('ECONNRESET'))) as never);
    await expect(provider.send('x@y.bj', 's', 't')).rejects.toThrow('ECONNRESET');
  });
});
