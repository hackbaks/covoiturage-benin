import { AxiosError, AxiosHeaders, InternalAxiosRequestConfig } from 'axios';
import { createApiClient, SessionExpiredError, StoredTokens, TokenStorage } from '../src/api/client';

type Handler = (config: InternalAxiosRequestConfig) => { status: number; data?: unknown } | Error;

function memoryStorage(initial: StoredTokens | null): TokenStorage & { value: StoredTokens | null } {
  const s = {
    value: initial,
    load: async () => s.value,
    save: async (t: StoredTokens) => void (s.value = t),
    clear: async () => void (s.value = null),
  };
  return s;
}

/** Transport simulé : chaque appel est consigné et la réponse est décidée par le test. */
function setup(initial: StoredTokens | null, handler: Handler) {
  const calls: { method?: string; url?: string; auth?: string }[] = [];
  const storage = memoryStorage(initial);
  const expired = jest.fn();
  const client = createApiClient({
    baseURL: 'http://api.test/api/v1',
    storage,
    onSessionExpired: expired,
    adapter: async (config) => {
      calls.push({ method: config.method, url: config.url, auth: String(config.headers.get?.('Authorization') ?? '') });
      const out = handler(config);
      if (out instanceof Error) throw out;
      const response = { status: out.status, statusText: '', data: out.data, headers: {}, config };
      if (out.status >= 400) throw new AxiosError('échec', String(out.status), config, null, response as never);
      return response as never;
    },
  });
  return { client, calls, storage, expired };
}

const ok = (data: unknown = {}) => ({ status: 200, data });

describe('client API', () => {
  it('joint le jeton d’accès aux requêtes', async () => {
    const { client, calls } = setup({ accessToken: 'A1', refreshToken: 'R1' }, () => ok());
    await client.http.get('/me');
    expect(calls[0].auth).toBe('Bearer A1');
  });

  it('n’envoie pas de jeton sur les routes de connexion', async () => {
    const { client, calls } = setup({ accessToken: 'A1', refreshToken: 'R1' }, () => ok({ sent: true }));
    await client.http.post('/auth/otp/request', { phone: '+22901000000' });
    expect(calls[0].auth).toBe('');
  });

  it('renouvelle le jeton sur un 401 puis rejoue la requête', async () => {
    let valid = 'A2';
    const { client, calls, storage } = setup({ accessToken: 'A1', refreshToken: 'R1' }, (c) => {
      if (c.url === '/auth/refresh') return ok({ accessToken: 'A2', refreshToken: 'R2' });
      return String(c.headers.get('Authorization')) === `Bearer ${valid}` ? ok({ id: 'u1' }) : { status: 401 };
    });
    const res = await client.http.get('/me');
    expect(res.data).toEqual({ id: 'u1' });
    expect(calls.map((c) => c.url)).toEqual(['/me', '/auth/refresh', '/me']);
    expect(storage.value).toEqual({ accessToken: 'A2', refreshToken: 'R2' });
  });

  it('plusieurs requêtes expirées en même temps ne déclenchent qu’UN SEUL renouvellement (jeton à usage unique)', async () => {
    let refreshCalls = 0;
    const { client } = setup({ accessToken: 'A1', refreshToken: 'R1' }, (c) => {
      if (c.url === '/auth/refresh') {
        refreshCalls++;
        return ok({ accessToken: 'A2', refreshToken: 'R2' });
      }
      return String(c.headers.get('Authorization')) === 'Bearer A2' ? ok({ url: c.url }) : { status: 401 };
    });
    const results = await Promise.all([client.http.get('/a'), client.http.get('/b'), client.http.get('/c'), client.http.get('/d')]);
    expect(results.map((r) => r.data.url)).toEqual(['/a', '/b', '/c', '/d']);
    expect(refreshCalls).toBe(1);
  });

  it('déconnecte quand le jeton de rafraîchissement est refusé', async () => {
    const { client, storage, expired } = setup({ accessToken: 'A1', refreshToken: 'R1' }, (c) => (c.url === '/auth/refresh' ? { status: 401 } : { status: 401 }));
    await expect(client.http.get('/me')).rejects.toBeInstanceOf(SessionExpiredError);
    expect(expired).toHaveBeenCalledTimes(1);
    expect(storage.value).toBeNull();
  });

  it('NE déconnecte PAS sur une simple panne réseau pendant le renouvellement', async () => {
    const { client, storage, expired } = setup({ accessToken: 'A1', refreshToken: 'R1' }, (c) =>
      c.url === '/auth/refresh' ? new AxiosError('Network Error', 'ERR_NETWORK', c) : { status: 401 },
    );
    await expect(client.http.get('/me')).rejects.toBeDefined();
    expect(expired).not.toHaveBeenCalled();
    expect(storage.value).toEqual({ accessToken: 'A1', refreshToken: 'R1' }); // la session est conservée
  });

  it('ne rejoue qu’une fois : pas de boucle si le 401 persiste après renouvellement', async () => {
    let refreshCalls = 0;
    const { client, calls } = setup({ accessToken: 'A1', refreshToken: 'R1' }, (c) => {
      if (c.url === '/auth/refresh') {
        refreshCalls++;
        return ok({ accessToken: 'A2', refreshToken: 'R2' });
      }
      return { status: 401 };
    });
    await expect(client.http.get('/me')).rejects.toBeDefined();
    expect(refreshCalls).toBe(1);
    expect(calls.filter((c) => c.url === '/me')).toHaveLength(2);
  });

  it('ne tente pas de renouvellement sans session', async () => {
    const { client, calls } = setup(null, () => ({ status: 401 }));
    await expect(client.http.get('/me')).rejects.toBeDefined();
    expect(calls.map((c) => c.url)).toEqual(['/me']);
  });

  it('un 401 sur la vérification du code est une erreur de saisie, pas une session expirée', async () => {
    const { client, calls, expired } = setup({ accessToken: 'A1', refreshToken: 'R1' }, () => ({ status: 401 }));
    await expect(client.http.post('/auth/otp/verify', { phone: 'x', code: '000000' })).rejects.toBeDefined();
    expect(calls).toHaveLength(1);
    expect(expired).not.toHaveBeenCalled();
  });

  it('ne rend pas les autres erreurs (404, 409, 500) silencieuses', async () => {
    for (const status of [404, 409, 500]) {
      const { client, calls } = setup({ accessToken: 'A1', refreshToken: 'R1' }, () => ({ status }));
      await expect(client.http.get('/x')).rejects.toMatchObject({ response: { status } });
      expect(calls).toHaveLength(1);
    }
  });
});

void AxiosHeaders;
