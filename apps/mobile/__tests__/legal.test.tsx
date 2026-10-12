import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({ document: 'TERMS' })),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('../src/api', () => ({
  getLegalTexts: jest.fn(),
  acceptLegal: jest.fn(),
  updateMe: jest.fn(),
  getMe: jest.fn(),
  getDriver: jest.fn(),
  applyAsDriver: jest.fn(),
  documentUploadUrl: jest.fn(),
  registerDocument: jest.fn(),
  uploadToPresigned: jest.fn(),
  apiErrorMessage: jest.fn((e: unknown) => (e as Error).message),
  httpStatus: jest.fn(() => null),
}));
jest.mock('../src/auth/store', () => {
  const state: { user: unknown; setUser: jest.Mock } = { user: null, setUser: jest.fn() };
  return { __state: state, useAuth: () => state };
});

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import * as storeModule from '../src/auth/store';
import DriverApply from '../app/driver/apply';
import LegalScreen from '../app/legal/[document]';
import EditProfile from '../app/edit-profile';
import Onboarding from '../app/onboarding';
import { paragraphLine } from '../src/lib/format';

const api = apiModule as unknown as Record<string, jest.Mock>;
const router = routerModule as unknown as { router: { push: jest.Mock }; useLocalSearchParams: jest.Mock };
const state = (storeModule as unknown as { __state: { user: unknown; setUser: jest.Mock } }).__state;

const TEXTS = [
  { document: 'TERMS', title: 'Conditions générales d’utilisation', version: '1.0-projet', paragraphs: ['Premier paragraphe.', 'Second paragraphe.'], validated: false },
  { document: 'PRIVACY', title: 'Politique de confidentialité', version: '1.0-projet', paragraphs: ['Vos données.'], validated: false },
  { document: 'DRIVER_CHARTER', title: 'Charte du conducteur', version: '1.0-projet', paragraphs: ['- Je publie uniquement des trajets que je ferais de toute façon.'], validated: true },
];
const me = (over: object = {}) => ({ id: 'u1', phone: '+2290197000000', firstName: null, lastName: null, district: null, photoKey: null, consentAt: null, createdAt: '', ...over });

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  jest.clearAllMocks();
  api.getLegalTexts.mockResolvedValue(TEXTS);
  api.httpStatus.mockReturnValue(null);
  router.useLocalSearchParams.mockReturnValue({ document: 'TERMS' });
  state.user = me();
});

describe('paragraphLine', () => {
  it('transforme un tiret de liste en puce et laisse le reste intact', () => {
    expect(paragraphLine('- Je publie')).toBe('•  Je publie');
    expect(paragraphLine('Texte normal - avec tiret')).toBe('Texte normal - avec tiret');
  });
});

describe('lecture d’un texte juridique', () => {
  it('affiche le titre, les paragraphes, la version et signale un texte provisoire', async () => {
    await renderWithClient(<LegalScreen />);
    expect(await screen.findByText('Conditions générales d’utilisation')).toBeTruthy();
    expect(screen.getByText('Premier paragraphe.')).toBeTruthy();
    expect(screen.getByText(/Version 1\.0-projet/)).toBeTruthy();
    expect(screen.getByText(/Version provisoire/)).toBeTruthy();
  });

  it('ne signale pas un texte validé comme provisoire', async () => {
    router.useLocalSearchParams.mockReturnValue({ document: 'DRIVER_CHARTER' });
    await renderWithClient(<LegalScreen />);
    expect(await screen.findByText('Charte du conducteur')).toBeTruthy();
    expect(screen.getByText('•  Je publie uniquement des trajets que je ferais de toute façon.')).toBeTruthy();
    expect(screen.queryByText(/Version provisoire/)).toBeNull();
  });

  it('refuse un document inconnu', async () => {
    router.useLocalSearchParams.mockReturnValue({ document: 'AUTRE' });
    await renderWithClient(<LegalScreen />);
    expect(await screen.findByText('Ce texte n’existe pas.')).toBeTruthy();
  });
});

describe('écran d’accueil : acceptation des conditions et de la confidentialité', () => {
  const fillName = () => fireEvent.changeText(screen.getByLabelText('Prénom'), 'Awa');
  const box = () => screen.getByLabelText('J’accepte les conditions d’utilisation et la politique de confidentialité');

  it('refuse de continuer tant que la case n’est pas cochée', async () => {
    await renderWithClient(<Onboarding />);
    await screen.findByLabelText('Continuer');
    await fillName();
    await fireEvent.press(screen.getByLabelText('Continuer'));
    expect(await screen.findByText(/Accepte les conditions/)).toBeTruthy();
    expect(api.updateMe).not.toHaveBeenCalled();
    expect(api.acceptLegal).not.toHaveBeenCalled();
  });

  it('enregistre le profil puis l’acceptation des deux textes dans leur version courante', async () => {
    api.updateMe.mockResolvedValue(me({ firstName: 'Awa' }));
    api.acceptLegal.mockResolvedValue({});
    const fresh = me({ firstName: 'Awa', consentAt: '2026-10-12T08:00:00Z', legal: { memberUpToDate: true, driverUpToDate: false, documents: [] } });
    api.getMe.mockResolvedValue(fresh);
    await renderWithClient(<Onboarding />);
    await waitFor(() => expect(api.getLegalTexts).toHaveBeenCalled());
    await fillName();
    await fireEvent.press(box());
    await fireEvent.press(screen.getByLabelText('Continuer'));

    await waitFor(() => expect(state.setUser).toHaveBeenCalledWith(fresh));
    expect(api.updateMe).toHaveBeenCalledWith({ firstName: 'Awa', lastName: undefined, district: undefined });
    expect(api.acceptLegal).toHaveBeenCalledWith('TERMS', '1.0-projet');
    expect(api.acceptLegal).toHaveBeenCalledWith('PRIVACY', '1.0-projet');
    expect(api.acceptLegal).not.toHaveBeenCalledWith('DRIVER_CHARTER', expect.anything());
  });

  it('affiche l’erreur et ne valide pas le profil quand le serveur refuse l’acceptation', async () => {
    api.updateMe.mockResolvedValue(me({ firstName: 'Awa' }));
    api.acceptLegal.mockRejectedValue(new Error('Ce texte a été mis à jour : relisez-le avant de l’accepter.'));
    await renderWithClient(<Onboarding />);
    await waitFor(() => expect(api.getLegalTexts).toHaveBeenCalled());
    await fillName();
    await fireEvent.press(box());
    await fireEvent.press(screen.getByLabelText('Continuer'));
    expect(await screen.findByText(/mis à jour/)).toBeTruthy();
    expect(state.setUser).not.toHaveBeenCalled();
  });

  it('propose de lire les textes avant de les accepter', async () => {
    await renderWithClient(<Onboarding />);
    await fireEvent.press(await screen.findByLabelText('Lire les conditions'));
    expect(router.router.push).toHaveBeenCalledWith('/legal/TERMS');
    await fireEvent.press(screen.getByLabelText('Lire la politique de confidentialité'));
    expect(router.router.push).toHaveBeenCalledWith('/legal/PRIVACY');
  });
});

describe('devenir conducteur : charte', () => {
  const notDriverYet = () => api.getDriver.mockRejectedValue(Object.assign(new Error('absent'), { status: 404 }));

  beforeEach(() => {
    api.httpStatus.mockImplementation((e: unknown) => (e as { status?: number }).status ?? null);
    state.user = me({ firstName: 'Awa', consentAt: 'x', legal: { memberUpToDate: true, driverUpToDate: false, documents: [] } });
  });

  it('affiche la charte et bloque « Commencer » tant qu’elle n’est pas acceptée', async () => {
    notDriverYet();
    await renderWithClient(<DriverApply />);
    expect(await screen.findByText('Charte du conducteur')).toBeTruthy();
    expect(screen.getByText('•  Je publie uniquement des trajets que je ferais de toute façon.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Commencer'));
    expect(api.acceptLegal).not.toHaveBeenCalled();
    expect(api.applyAsDriver).not.toHaveBeenCalled();
  });

  it('enregistre l’acceptation de la charte puis active le mode conducteur', async () => {
    notDriverYet();
    api.acceptLegal.mockResolvedValue({});
    api.getMe.mockResolvedValue(me({ legal: { memberUpToDate: true, driverUpToDate: true, documents: [] } }));
    api.applyAsDriver.mockResolvedValue({});
    await renderWithClient(<DriverApply />);
    await fireEvent.press(await screen.findByLabelText('J’ai lu et j’accepte la charte du conducteur'));
    await fireEvent.press(screen.getByLabelText('Commencer'));
    await waitFor(() => expect(api.applyAsDriver).toHaveBeenCalled());
    expect(api.acceptLegal).toHaveBeenCalledWith('DRIVER_CHARTER', '1.0-projet');
    expect(state.setUser).toHaveBeenCalled();
    // L'acceptation précède l'activation.
    expect(api.acceptLegal.mock.invocationCallOrder[0]).toBeLessThan(api.applyAsDriver.mock.invocationCallOrder[0]);
  });

  it('ne redemande pas la charte à un conducteur qui l’a déjà acceptée', async () => {
    state.user = me({ firstName: 'Awa', consentAt: 'x', legal: { memberUpToDate: true, driverUpToDate: true, documents: [] } });
    notDriverYet();
    api.applyAsDriver.mockResolvedValue({});
    await renderWithClient(<DriverApply />);
    await fireEvent.press(await screen.findByLabelText('Commencer'));
    await waitFor(() => expect(api.applyAsDriver).toHaveBeenCalled());
    expect(api.acceptLegal).not.toHaveBeenCalled();
    expect(screen.queryByText('Charte du conducteur')).toBeNull();
  });
});

describe('devenir conducteur : texte mis à jour entre-temps', () => {
  it('relit les textes et redemande l’acceptation quand le serveur signale une version périmée', async () => {
    api.httpStatus.mockImplementation((e: unknown) => (e as { status?: number }).status ?? null);
    state.user = me({ firstName: 'Awa', consentAt: 'x', legal: { memberUpToDate: true, driverUpToDate: false, documents: [] } });
    api.getDriver.mockRejectedValue(Object.assign(new Error('absent'), { status: 404 }));
    api.acceptLegal.mockRejectedValue(Object.assign(new Error('Ce texte a été mis à jour : relisez-le avant de l’accepter.'), { status: 409 }));
    await renderWithClient(<DriverApply />);
    await fireEvent.press(await screen.findByLabelText('J’ai lu et j’accepte la charte du conducteur'));
    await fireEvent.press(screen.getByLabelText('Commencer'));
    expect(await screen.findByText(/mis à jour/)).toBeTruthy();
    await waitFor(() => expect(api.getLegalTexts.mock.calls.length).toBeGreaterThan(1)); // textes rechargés
    expect(api.applyAsDriver).not.toHaveBeenCalled();
    // La case est décochée : il faut relire et accepter à nouveau.
    expect(screen.getByLabelText('J’ai lu et j’accepte la charte du conducteur').props.accessibilityState.checked).toBe(false);
  });
});

describe('modification du profil', () => {
  it('conserve l’état d’acceptation des textes (PATCH /me ne le renvoie pas)', async () => {
    const legal = { memberUpToDate: true, driverUpToDate: true, documents: [] };
    state.user = me({ firstName: 'Awa', consentAt: 'x', legal });
    api.updateMe.mockResolvedValue(me({ firstName: 'Awa', lastName: 'K', consentAt: 'x' }));
    await render(<EditProfile />);
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(state.setUser).toHaveBeenCalled());
    expect(state.setUser.mock.calls[0][0].legal).toEqual(legal);
  });
});
