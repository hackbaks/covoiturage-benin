import { ExpoPushProvider } from './expo-push.provider';

const tokens = (n: number) => Array.from({ length: n }, (_, i) => `ExponentPushToken[tok${i}]`);
const reply = (data: unknown, ok = true, status = 200) => jest.fn().mockResolvedValue({ ok, status, json: async () => ({ data }) });
const ok = { status: 'ok' };
const dead = { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } };
const transient = { status: 'error', message: 'x', details: { error: 'MessageRateExceeded' } };

describe('ExpoPushProvider', () => {
  it('envoie un message par jeton, avec priorité haute et données', async () => {
    const http = reply([ok, ok]);
    const res = await new ExpoPushProvider(undefined, http as never).send(tokens(2), 'Titre', 'Corps', { type: 'NEW_MESSAGE', bookingId: 'b1' });
    expect(res).toEqual({ delivered: 2, invalidTokens: [] });
    const sent = JSON.parse(http.mock.calls[0][1].body);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ to: 'ExponentPushToken[tok0]', title: 'Titre', body: 'Corps', priority: 'high', data: { type: 'NEW_MESSAGE', bookingId: 'b1' } });
  });

  it('signale les appareils désinstallés pour qu’ils soient nettoyés', async () => {
    const res = await new ExpoPushProvider(undefined, reply([ok, dead]) as never).send(tokens(2), 'T', 'B');
    expect(res).toEqual({ delivered: 1, invalidTokens: ['ExponentPushToken[tok1]'] });
  });

  it('déclare mort un jeton qui n’est pas un jeton Expo, sans l’envoyer', async () => {
    const http = reply([ok]);
    const res = await new ExpoPushProvider(undefined, http as never).send(['ExponentPushToken[ok]', 'fcm:APA91b...'], 'T', 'B');
    expect(res.invalidTokens).toEqual(['fcm:APA91b...']);
    expect(JSON.parse(http.mock.calls[0][1].body)).toHaveLength(1);
  });

  it('ne contacte pas Expo quand aucun jeton n’est valide', async () => {
    const http = jest.fn();
    expect(await new ExpoPushProvider(undefined, http as never).send(['n-importe-quoi'], 'T', 'B')).toEqual({ delivered: 0, invalidTokens: ['n-importe-quoi'] });
    expect(http).not.toHaveBeenCalled();
  });

  it('découpe par lots de 100', async () => {
    const http = jest.fn().mockImplementation(async (_u: string, init: { body: string }) => ({ ok: true, status: 200, json: async () => ({ data: JSON.parse(init.body).map(() => ok) }) }));
    const res = await new ExpoPushProvider(undefined, http as never).send(tokens(250), 'T', 'B');
    expect(http).toHaveBeenCalledTimes(3);
    expect(res.delivered).toBe(250);
  });

  it('lève une erreur sur une panne transitoire pour que l’envoi soit retenté', async () => {
    await expect(new ExpoPushProvider(undefined, reply([transient]) as never).send(tokens(1), 'T', 'B')).rejects.toThrow('Échec Expo Push');
    await expect(new ExpoPushProvider(undefined, reply([], false, 503) as never).send(tokens(1), 'T', 'B')).rejects.toThrow('HTTP 503');
  });

  it('refuse une réponse de forme inattendue au lieu de supposer un succès', async () => {
    await expect(new ExpoPushProvider(undefined, reply([ok]) as never).send(tokens(2), 'T', 'B')).rejects.toThrow('inattendue');
  });

  it('joint le jeton d’accès Expo quand il est configuré, sans jamais le mettre dans le corps', async () => {
    const http = reply([ok]);
    await new ExpoPushProvider('secret-expo', http as never).send(tokens(1), 'T', 'B');
    expect(http.mock.calls[0][1].headers.Authorization).toBe('Bearer secret-expo');
    expect(http.mock.calls[0][1].body).not.toContain('secret-expo');
  });
});
