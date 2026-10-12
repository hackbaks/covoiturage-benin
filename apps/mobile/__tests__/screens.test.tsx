import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Linking } from 'react-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ phone: '+2290197000000' }),
}));
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied', granted: false })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(async () => undefined), NotificationFeedbackType: { Warning: 'warning' } }));
jest.mock('../src/api', () => ({
  requestOtp: jest.fn(),
  triggerEmergency: jest.fn(),
  apiErrorMessage: jest.fn((e: unknown) => (e as Error).message),
  httpStatus: jest.fn(() => null),
}));
jest.mock('../src/auth/store', () => {
  const signIn = jest.fn();
  return { __signIn: signIn, useAuth: (select: (s: unknown) => unknown) => select({ signIn }) };
});

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import * as storeModule from '../src/auth/store';
import Code from '../app/(auth)/code';
import Login from '../app/(auth)/login';
import Sos from '../app/sos';

const api = apiModule as unknown as { requestOtp: jest.Mock; triggerEmergency: jest.Mock; httpStatus: jest.Mock };
const router = (routerModule as unknown as { router: { push: jest.Mock } }).router;
const signIn = (storeModule as unknown as { __signIn: jest.Mock }).__signIn;

beforeEach(() => {
  jest.clearAllMocks();
  api.httpStatus.mockReturnValue(null);
});

describe('écran de connexion', () => {
  it('refuse un numéro illisible sans appeler le serveur', async () => {
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('Numéro de téléphone'), 'abc');
    await fireEvent.press(screen.getByLabelText('Recevoir mon code'));
    expect(await screen.findByText(/Numéro invalide/)).toBeTruthy();
    expect(api.requestOtp).not.toHaveBeenCalled();
  });

  it('normalise un numéro à la béninoise et passe à la saisie du code', async () => {
    api.requestOtp.mockResolvedValue({ sent: true });
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('Numéro de téléphone'), '01 97 00 00 00');
    await fireEvent.press(screen.getByLabelText('Recevoir mon code'));
    await waitFor(() => expect(api.requestOtp).toHaveBeenCalledWith('+2290197000000'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/code', params: { phone: '+2290197000000' } });
  });

  it('affiche l’erreur du serveur (par exemple trop de demandes) et reste sur place', async () => {
    api.requestOtp.mockRejectedValue(new Error('Trop de tentatives. Patientez un instant.'));
    await render(<Login />);
    await fireEvent.changeText(screen.getByLabelText('Numéro de téléphone'), '0197000000');
    await fireEvent.press(screen.getByLabelText('Recevoir mon code'));
    expect(await screen.findByText('Trop de tentatives. Patientez un instant.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('écran du code', () => {
  it('valide automatiquement au sixième chiffre', async () => {
    signIn.mockResolvedValue({});
    await render(<Code />);
    await fireEvent.changeText(screen.getByLabelText('Code reçu par SMS'), '123456');
    await waitFor(() => expect(signIn).toHaveBeenCalledWith('+2290197000000', '123456'));
  });

  it('ignore les caractères qui ne sont pas des chiffres', async () => {
    await render(<Code />);
    await fireEvent.changeText(screen.getByLabelText('Code reçu par SMS'), '12 ab-34');
    expect(screen.getByLabelText('Code reçu par SMS').props.value).toBe('1234');
    expect(signIn).not.toHaveBeenCalled();
  });

  it('un mauvais code affiche un message clair et vide le champ', async () => {
    signIn.mockRejectedValue(new Error('refusé'));
    api.httpStatus.mockReturnValue(401);
    await render(<Code />);
    await fireEvent.changeText(screen.getByLabelText('Code reçu par SMS'), '000000');
    expect(await screen.findByText('Code invalide ou expiré.')).toBeTruthy();
    expect(screen.getByLabelText('Code reçu par SMS').props.value).toBe('');
  });

  it('masque le numéro à l’écran', async () => {
    await render(<Code />);
    expect(screen.getByText(/\+229 •• •• •• 00/)).toBeTruthy();
    expect(screen.queryByText(/0197000000/)).toBeNull();
  });
});

describe('écran d’urgence', () => {
  it('propose toujours d’appeler les secours, même sans réseau', async () => {
    api.triggerEmergency.mockRejectedValue(new Error('réseau'));
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    await render(<Sos />);

    await fireEvent.press(screen.getByLabelText('📞 Police / Gendarmerie : 117'));
    expect(open).toHaveBeenCalledWith('tel:117');

    await fireEvent.press(screen.getByLabelText('Envoyer une alerte'));
    expect(await screen.findByText(/Impossible de joindre notre équipe/)).toBeTruthy();
    // Les numéros restent affichés et utilisables
    expect(screen.getByLabelText('📞 Sapeurs-pompiers : 118')).toBeTruthy();
    expect(screen.getByLabelText('Réessayer')).toBeTruthy();
  });

  it('envoie l’alerte sans position plutôt que de ne rien envoyer, sans inventer de coordonnées', async () => {
    api.triggerEmergency.mockResolvedValue({ eventId: 'e1', numbers: [{ label: 'Police', number: '117' }], message: 'Notre équipe a été prévenue.' });
    await render(<Sos />);
    await fireEvent.press(screen.getByLabelText('Envoyer une alerte'));
    expect(await screen.findByText('Notre équipe a été prévenue.')).toBeTruthy();
    const sent = api.triggerEmergency.mock.calls[0][0];
    expect(sent.lat).toBeUndefined();
    expect(sent.lng).toBeUndefined();
    expect(screen.getByLabelText('📞 Police : 117')).toBeTruthy(); // numéros du serveur
  });
});
