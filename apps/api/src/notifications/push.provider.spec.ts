import { FcmPushProvider } from './push.provider';

const ok = { success: true };
const dead = { success: false, error: { code: 'messaging/registration-token-not-registered' } };
const transient = { success: false, error: { code: 'messaging/internal-error' } };

describe('FcmPushProvider', () => {
  it('compte les livraisons et signale les jetons morts', async () => {
    const messaging = { sendEachForMulticast: jest.fn().mockResolvedValue({ responses: [ok, dead, ok] }) };
    const res = await new FcmPushProvider(messaging).send(['a', 'b', 'c'], 'T', 'B', { type: 'X' });
    expect(res).toEqual({ delivered: 2, invalidTokens: ['b'] });
    expect(messaging.sendEachForMulticast).toHaveBeenCalledWith(
      expect.objectContaining({ tokens: ['a', 'b', 'c'], notification: { title: 'T', body: 'B' }, android: { priority: 'high' } }),
    );
  });

  it('ne tente rien sans appareil', async () => {
    const messaging = { sendEachForMulticast: jest.fn() };
    expect(await new FcmPushProvider(messaging).send([], 'T', 'B')).toEqual({ delivered: 0, invalidTokens: [] });
    expect(messaging.sendEachForMulticast).not.toHaveBeenCalled();
  });

  it('lève une erreur sur un échec transitoire pour que l’envoi soit retenté', async () => {
    const messaging = { sendEachForMulticast: jest.fn().mockResolvedValue({ responses: [transient] }) };
    await expect(new FcmPushProvider(messaging).send(['a'], 'T', 'B')).rejects.toThrow('Échec FCM');
  });

  it('ne retente pas quand tous les jetons sont définitivement morts (ils sont nettoyés)', async () => {
    const messaging = { sendEachForMulticast: jest.fn().mockResolvedValue({ responses: [dead] }) };
    expect(await new FcmPushProvider(messaging).send(['a'], 'T', 'B')).toEqual({ delivered: 0, invalidTokens: ['a'] });
  });
});
