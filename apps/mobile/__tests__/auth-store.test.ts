import { AxiosError } from 'axios';

// Les mocks sont créés DANS la fabrique : elle s'exécute à l'import, avant toute constante du fichier.
jest.mock('../src/api', () => {
  const client = { accessToken: jest.fn(), refreshToken: jest.fn(), setTokens: jest.fn(async () => undefined) };
  return {
    __client: client,
    apiClient: () => client,
    getMe: jest.fn(),
    verifyOtp: jest.fn(),
    logoutRequest: jest.fn(),
    httpStatus: (e: unknown) => (e as { response?: { status: number } }).response?.status ?? null,
    setSessionExpiredListener: jest.fn(),
  };
});

import * as apiModule from '../src/api';
import { needsOnboarding, useAuth } from '../src/auth/store';

const api = apiModule as unknown as {
  __client: { accessToken: jest.Mock; refreshToken: jest.Mock; setTokens: jest.Mock };
  getMe: jest.Mock;
  verifyOtp: jest.Mock;
  logoutRequest: jest.Mock;
};
const client = api.__client;

const me = (over: object = {}) => ({ id: 'u1', phone: '+2290197000000', firstName: 'Awa', lastName: null, district: null, photoKey: null, consentAt: '2026-10-12T08:00:00Z', createdAt: '', ...over });
const httpError = (status: number) => Object.assign(new AxiosError('x'), { response: { status } });
const networkError = () => new AxiosError('Network Error', 'ERR_NETWORK');

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.setState({ status: 'loading', user: null, error: null });
});

describe('démarrage', () => {
  it('sans jeton : déconnecté, sans appel réseau', async () => {
    client.accessToken.mockResolvedValue(null);
    await useAuth.getState().bootstrap();
    expect(useAuth.getState().status).toBe('signedOut');
    expect(api.getMe).not.toHaveBeenCalled();
  });

  it('avec une session valide : connecté avec son profil', async () => {
    client.accessToken.mockResolvedValue('A');
    api.getMe.mockResolvedValue(me());
    await useAuth.getState().bootstrap();
    expect(useAuth.getState()).toMatchObject({ status: 'signedIn', user: { id: 'u1' } });
  });

  it('session refusée (401) : jetons effacés et retour à la connexion', async () => {
    client.accessToken.mockResolvedValue('A');
    api.getMe.mockRejectedValue(httpError(401));
    await useAuth.getState().bootstrap();
    expect(useAuth.getState().status).toBe('signedOut');
    expect(client.setTokens).toHaveBeenCalledWith(null);
  });

  it('simple panne réseau : la session est CONSERVÉE (écran d’erreur avec « Réessayer »)', async () => {
    client.accessToken.mockResolvedValue('A');
    api.getMe.mockRejectedValue(networkError());
    await useAuth.getState().bootstrap();
    expect(useAuth.getState().status).toBe('error');
    expect(useAuth.getState().error).toContain('connexion');
    expect(client.setTokens).not.toHaveBeenCalled();
  });

  it('panne serveur (503) : la session est conservée aussi', async () => {
    client.accessToken.mockResolvedValue('A');
    api.getMe.mockRejectedValue(httpError(503));
    await useAuth.getState().bootstrap();
    expect(useAuth.getState().status).toBe('error');
    expect(client.setTokens).not.toHaveBeenCalled();
  });
});

describe('connexion et déconnexion', () => {
  it('enregistre les jetons puis charge le profil', async () => {
    api.verifyOtp.mockResolvedValue({ accessToken: 'A', refreshToken: 'R', expiresIn: '15m' });
    api.getMe.mockResolvedValue(me());
    const user = await useAuth.getState().signIn('+2290197000000', '123456');
    expect(client.setTokens).toHaveBeenCalledWith({ accessToken: 'A', refreshToken: 'R' });
    expect(user.id).toBe('u1');
    expect(useAuth.getState().status).toBe('signedIn');
  });

  it('un code refusé ne crée aucune session', async () => {
    api.verifyOtp.mockRejectedValue(httpError(401));
    await expect(useAuth.getState().signIn('+2290197000000', '000000')).rejects.toBeDefined();
    expect(client.setTokens).not.toHaveBeenCalled();
    expect(useAuth.getState().status).not.toBe('signedIn');
  });

  it('la déconnexion révoque la session côté serveur et efface les jetons', async () => {
    useAuth.setState({ status: 'signedIn', user: me() as never });
    client.refreshToken.mockResolvedValue('R');
    api.logoutRequest.mockResolvedValue(undefined);
    await useAuth.getState().signOut();
    expect(api.logoutRequest).toHaveBeenCalledWith('R');
    expect(client.setTokens).toHaveBeenCalledWith(null);
    expect(useAuth.getState()).toMatchObject({ status: 'signedOut', user: null });
  });

  it('se déconnecte localement même si le serveur est injoignable', async () => {
    useAuth.setState({ status: 'signedIn', user: me() as never });
    client.refreshToken.mockResolvedValue('R');
    api.logoutRequest.mockRejectedValue(networkError());
    await useAuth.getState().signOut();
    expect(client.setTokens).toHaveBeenCalledWith(null);
    expect(useAuth.getState().status).toBe('signedOut');
  });
});

describe('needsOnboarding', () => {
  it('exige le prénom et le consentement', () => {
    expect(needsOnboarding(null)).toBe(false);
    expect(needsOnboarding(me() as never)).toBe(false);
    expect(needsOnboarding(me({ firstName: null }) as never)).toBe(true);
    expect(needsOnboarding(me({ consentAt: null }) as never)).toBe(true);
  });

  it('exige l’acceptation des textes à jour quand le serveur la signale manquante', () => {
    const legal = (memberUpToDate: boolean) => ({ memberUpToDate, driverUpToDate: false, documents: [] });
    expect(needsOnboarding(me({ legal: legal(false) }) as never)).toBe(true);
    expect(needsOnboarding(me({ legal: legal(true) }) as never)).toBe(false);
    // Sans information (réponse d'un autre point d'accès), on ne bloque pas : le serveur refuse de toute façon les actions sensibles.
    expect(needsOnboarding(me() as never)).toBe(false);
  });
});
