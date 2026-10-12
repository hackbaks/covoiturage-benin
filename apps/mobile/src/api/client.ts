import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig, isAxiosError } from 'axios';
import type { Tokens } from './types';

export interface StoredTokens {
  accessToken: string;
  refreshToken: string;
}

/** Stockage des jetons (Keychain / Keystore en production, mémoire dans les tests). */
export interface TokenStorage {
  load(): Promise<StoredTokens | null>;
  save(tokens: StoredTokens): Promise<void>;
  clear(): Promise<void>;
}

export interface ClientOptions {
  baseURL: string;
  storage: TokenStorage;
  /** Appelée quand la session ne peut plus être renouvelée (jeton refusé) : l'application doit se déconnecter. */
  onSessionExpired: () => void;
  timeoutMs?: number;
  /** Remplace le transport HTTP (tests). */
  adapter?: InternalAxiosRequestConfig['adapter'];
}

type Retriable = InternalAxiosRequestConfig & { _retried?: boolean };

/** Routes d'authentification : un 401 y signifie « identifiants refusés », pas « jeton expiré ». */
const isAuthRoute = (url?: string) => !!url && /\/auth\/(otp\/request|otp\/verify|refresh|logout)$/.test(url.split('?')[0]);

export function createApiClient(opts: ClientOptions) {
  const http: AxiosInstance = axios.create({ baseURL: opts.baseURL, timeout: opts.timeoutMs ?? 15_000, adapter: opts.adapter });
  // Instance sans intercepteurs pour renouveler le jeton (évite toute boucle).
  const bare: AxiosInstance = axios.create({ baseURL: opts.baseURL, timeout: opts.timeoutMs ?? 15_000, adapter: opts.adapter });

  let tokens: StoredTokens | null = null;
  let loaded = false;
  let refreshing: Promise<StoredTokens> | null = null;

  async function current(): Promise<StoredTokens | null> {
    if (!loaded) {
      tokens = await opts.storage.load();
      loaded = true;
    }
    return tokens;
  }

  async function setTokens(next: StoredTokens | null) {
    tokens = next;
    loaded = true;
    if (next) await opts.storage.save(next);
    else await opts.storage.clear();
  }

  /**
   * Le jeton de rafraîchissement ne sert QU'UNE fois (rotation) : si deux requêtes expirent en même temps, une seule
   * doit le renouveler, les autres attendent le résultat. Sinon la seconde présenterait un jeton déjà utilisé.
   */
  function refresh(): Promise<StoredTokens> {
    refreshing ??= (async () => {
      const t = await current();
      if (!t) throw new SessionExpiredError();
      try {
        const res = await bare.post<Tokens>('/auth/refresh', { refreshToken: t.refreshToken });
        const next = { accessToken: res.data.accessToken, refreshToken: res.data.refreshToken };
        await setTokens(next);
        return next;
      } catch (e) {
        // Jeton refusé = session terminée. Une panne réseau, elle, ne doit PAS déconnecter l'utilisateur.
        if (isAxiosError(e) && e.response && (e.response.status === 401 || e.response.status === 403)) {
          await setTokens(null);
          opts.onSessionExpired();
          throw new SessionExpiredError();
        }
        throw e;
      }
    })().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  http.interceptors.request.use(async (config) => {
    const t = await current();
    if (t && !config.headers.Authorization && !isAuthRoute(config.url)) config.headers.Authorization = `Bearer ${t.accessToken}`;
    return config;
  });

  http.interceptors.response.use(
    (r) => r,
    async (error: unknown) => {
      if (!isAxiosError(error) || error.response?.status !== 401) throw error;
      const config = error.config as Retriable | undefined;
      if (!config || config._retried || isAuthRoute(config.url)) throw error;
      if (!(await current())) throw error;

      config._retried = true;
      const next = await refresh();
      config.headers.Authorization = `Bearer ${next.accessToken}`;
      return http.request(config);
    },
  );

  return {
    http,
    setTokens,
    /** Jeton d'accès courant (connexion temps réel). */
    async accessToken() {
      return (await current())?.accessToken ?? null;
    },
    async refreshToken() {
      return (await current())?.refreshToken ?? null;
    },
    /** Force un renouvellement (par exemple avant d'ouvrir une connexion temps réel). */
    refresh,
  };
}

export class SessionExpiredError extends Error {
  constructor() {
    super('Session expirée');
    this.name = 'SessionExpiredError';
  }
}

export type ApiClient = ReturnType<typeof createApiClient>;
export { AxiosError };
