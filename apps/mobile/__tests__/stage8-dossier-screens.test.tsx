import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: jest.fn(),
  Redirect: ({ href }: { href: string }) => require('react').createElement(require('react-native').Text, null, `redirect:${href}`),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));
jest.mock('../src/api', () => ({
  ...require('../test-utils/setup').createApiMock(),
  getDriverV2: jest.fn(),
  getDriverRequirements: jest.fn(),
}));

jest.mock('../src/auth/store', () => {
  const state = { user: { id: 'u', legal: { driverUpToDate: true } }, setUser: jest.fn() };
  return { useAuth: () => state };
});

import * as ImagePicker from 'expo-image-picker';
import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import Dossier from '../app/driver/dossier';
import PieceNew from '../app/driver/piece-new';
import PieceDetail from '../app/driver/piece/[id]';
import Pieces from '../app/driver/pieces';
import Apply from '../app/driver/apply';
import { renderWithClient } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { router, useLocalSearchParams } = routerModule as unknown as { router: { push: jest.Mock; replace: jest.Mock }; useLocalSearchParams: jest.Mock };
const picker = ImagePicker as unknown as Record<string, jest.Mock>;

const profile = (over: Record<string, unknown> = {}) => ({
  userId: 'u', verificationStatus: 'UNDER_REVIEW', rejectionReason: null, suspended: false, status: 'DRAFT', complementsRequested: false,
  requiredDocuments: { version: 1, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] },
  documents: [
    { id: 'd1', type: 'ID_CARD', status: 'VERIFIED', expiresAt: null, reviewNote: null, createdAt: '2026-10-01T00:00:00Z', vehicleId: null },
    { id: 'd2', type: 'DRIVING_LICENSE', status: 'REJECTED', expiresAt: null, reviewNote: 'Photo floue', createdAt: '2026-10-02T00:00:00Z', vehicleId: null },
  ],
  vehicles: [{ id: 'v1', plate: 'BB 1234 RB', brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3, active: true }],
  eligibility: { eligible: false, reasons: [], vehicles: [{ vehicleId: 'v1', plate: 'BB 1234 RB', publishable: false, reasons: [] }] },
  ...over,
});

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  for (const m of [router.push, router.replace]) m.mockClear();
  useLocalSearchParams.mockReset();
});

describe('B1 — Mon dossier', () => {
  it('affiche la progression calculée et les critères réels', async () => {
    api.getDriverV2.mockResolvedValue(profile());
    await renderWithClient(<Dossier />);
    expect(await screen.findByText('Pourquoi je ne peux pas publier')).toBeTruthy();
    expect(screen.getAllByText('1/4 pièces validées').length).toBeGreaterThan(0);
    expect(screen.getByText('Photo floue')).toBeTruthy();
    expect(screen.getAllByText('Incomplet').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText('Compléter mon dossier'));
    expect(router.push).toHaveBeenCalledWith('/driver/pieces');
  });

  it('affiche clairement un complément demandé', async () => {
    api.getDriverV2.mockResolvedValue(profile({ status: 'PENDING_REVIEW', complementsRequested: true, verificationStatus: 'TO_COMPLETE', rejectionReason: 'Photo du permis illisible' }));
    await renderWithClient(<Dossier />);
    expect((await screen.findAllByText('Complément demandé')).length).toBeGreaterThan(0);
    expect(screen.getByText('Message de l’équipe : Photo du permis illisible')).toBeTruthy();
  });

  it('pointe vers l’écran de suspension quand le compte est bloqué', async () => {
    api.getDriverV2.mockResolvedValue(profile({ status: 'SUSPENDED', suspended: true }));
    await renderWithClient(<Dossier />);
    await fireEvent.press(await screen.findByLabelText('Voir le détail'));
    expect(router.push).toHaveBeenCalledWith('/driver/suspendu');
  });

  it('propose « Réessayer » quand le réseau échoue', async () => {
    api.getDriverV2.mockRejectedValueOnce(new Error('Réseau indisponible')).mockResolvedValue(profile());
    await renderWithClient(<Dossier />);
    expect(await screen.findByText('Réseau indisponible')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Pourquoi je ne peux pas publier')).toBeTruthy();
  });
});

describe('B2 — Mes pièces', () => {
  it('groupe les pièces du conducteur et celles du véhicule, et ouvre le dépôt d’une pièce manquante', async () => {
    api.getDriverV2.mockResolvedValue(profile());
    await renderWithClient(<Pieces />);
    expect(await screen.findByText('Mes documents')).toBeTruthy();
    expect(screen.getByText('Toyota Corolla')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Carte grise, Manquante/));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/driver/piece-new', params: { type: 'VEHICLE_REGISTRATION', vehicleId: 'v1' } });
    await fireEvent.press(screen.getByLabelText(/^Permis de conduire, Refusée/));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/driver/piece/[id]', params: { id: 'd2' } });
  });
});

describe('B4 — Pièce refusée', () => {
  it('affiche le motif du refus et propose un nouveau dépôt', async () => {
    useLocalSearchParams.mockReturnValue({ id: 'd2' });
    api.getDriverV2.mockResolvedValue(profile());
    await renderWithClient(<PieceDetail />);
    expect(await screen.findByText('Motif du refus : Photo floue')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Déposer une nouvelle pièce'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/driver/piece-new', params: { type: 'DRIVING_LICENSE' } });
  });

  it('signale une pièce introuvable', async () => {
    useLocalSearchParams.mockReturnValue({ id: 'zzz' });
    api.getDriverV2.mockResolvedValue(profile());
    await renderWithClient(<PieceDetail />);
    expect(await screen.findByText('Pièce introuvable')).toBeTruthy();
  });
});

describe('B3 — Déposer une pièce', () => {
  it('exige la date d’expiration de l’assurance avant tout envoi', async () => {
    useLocalSearchParams.mockReturnValue({ type: 'INSURANCE', vehicleId: 'v1' });
    api.getDriverV2.mockResolvedValue(profile());
    picker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file://a.jpg', mimeType: 'image/jpeg', fileName: 'a.jpg', fileSize: 1000 }] });
    await renderWithClient(<PieceNew />);
    expect(await screen.findByText('Toyota Corolla · BB 1234 RB')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Choisir dans la galerie'));
    expect(await screen.findByText('a.jpg')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Envoyer la pièce'));
    expect(await screen.findByText('La date d’expiration est obligatoire pour cette pièce.')).toBeTruthy();
    expect(api.documentUploadUrl).not.toHaveBeenCalled();
  });

  it('envoie le fichier puis enregistre la pièce rattachée au véhicule', async () => {
    useLocalSearchParams.mockReturnValue({ type: 'INSURANCE', vehicleId: 'v1' });
    api.getDriverV2.mockResolvedValue(profile());
    picker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file://a.jpg', mimeType: 'image/jpeg', fileName: 'a.jpg', fileSize: 1000 }] });
    api.documentUploadUrl.mockResolvedValue({ key: 'drivers/u/a.jpg', url: 'x', fields: {}, expiresInSeconds: 60 });
    api.uploadToPresigned.mockResolvedValue(undefined);
    api.registerDocument.mockResolvedValue({});
    await renderWithClient(<PieceNew />);
    await fireEvent.press(await screen.findByLabelText('Choisir dans la galerie'));
    await screen.findByText('a.jpg');
    await fireEvent.changeText(screen.getByLabelText(/Date d’expiration/), '31/12/2030');
    await fireEvent.press(screen.getByLabelText('Envoyer la pièce'));
    await waitFor(() => expect(api.registerDocument).toHaveBeenCalledWith({ type: 'INSURANCE', storageKey: 'drivers/u/a.jpg', expiresAt: '2030-12-31T22:59:00.000Z', vehicleId: 'v1' }));
    expect(router.replace).toHaveBeenCalledWith('/driver/pieces');
  });

  it('propose d’ouvrir les réglages quand la permission est refusée', async () => {
    useLocalSearchParams.mockReturnValue({ type: 'ID_CARD' });
    api.getDriverV2.mockResolvedValue(profile());
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false });
    await renderWithClient(<PieceNew />);
    await fireEvent.press(await screen.findByLabelText('Prendre une photo'));
    expect(await screen.findByText('Autorisation nécessaire')).toBeTruthy();
    expect(screen.getByLabelText('Ouvrir les réglages')).toBeTruthy();
  });

  it('demande confirmation avant de remettre un dossier approuvé en examen', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    useLocalSearchParams.mockReturnValue({ type: 'ID_CARD' });
    api.getDriverV2.mockResolvedValue(profile({ status: 'APPROVED' }));
    picker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ uri: 'file://a.jpg', mimeType: 'image/jpeg', fileName: 'a.jpg', fileSize: 1000 }] });
    await renderWithClient(<PieceNew />);
    await fireEvent.press(await screen.findByLabelText('Choisir dans la galerie'));
    await screen.findByText('a.jpg');
    await fireEvent.press(screen.getByLabelText('Envoyer la pièce'));
    expect(alert).toHaveBeenCalledWith('Remettre le dossier en examen ?', expect.any(String), expect.any(Array));
    expect(api.documentUploadUrl).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe('B12 — Candidature conducteur', () => {
  it('avant de commencer, annonce la liste des pièces sans en inventer', async () => {
    api.getDriver.mockRejectedValue(Object.assign(new Error('absent'), { status: 404 }));
    api.httpStatus.mockImplementation((e: unknown) => (e as { status?: number }).status ?? null);
    api.getLegalTexts.mockResolvedValue([]);
    api.getDriverRequirements.mockResolvedValue({ version: 3, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] });
    await renderWithClient(<Apply />);
    expect(await screen.findByText('Pièces à fournir')).toBeTruthy();
    expect(await screen.findByText('Permis de conduire')).toBeTruthy();
    expect(screen.getByText('Pièce d\'identité')).toBeTruthy();
    expect(screen.getByText('Carte grise')).toBeTruthy();
    expect(screen.getByText('Assurance')).toBeTruthy();
    expect(screen.getAllByText('Date d’expiration obligatoire')).toHaveLength(1);
    expect(screen.queryByText(/version/i)).toBeNull();
    expect(screen.getByLabelText('Commencer')).toBeTruthy();
  });

  it('erreur sur les pièces exigées : message et « Réessayer », sans bloquer « Commencer »', async () => {
    api.getDriver.mockRejectedValue({ status: 404 });
    api.httpStatus.mockImplementation((e: unknown) => (e as { status?: number }).status ?? null);
    api.getLegalTexts.mockResolvedValue([]);
    api.getDriverRequirements.mockRejectedValueOnce(new Error('Réseau indisponible')).mockResolvedValue({ version: 1, driver: ['ID_CARD'], vehicle: [], expiryRequired: [] });
    await renderWithClient(<Apply />);
    expect(await screen.findByText('Réseau indisponible')).toBeTruthy();
    expect(screen.getByLabelText('Commencer')).toBeTruthy();
    await fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByText('Pièce d\'identité')).toBeTruthy();
    expect(screen.queryByText('Pour chaque véhicule')).toBeNull();
  });

  it('envoie un candidat existant vers son dossier', async () => {
    api.getDriver.mockResolvedValue({ userId: 'u' });
    api.getLegalTexts.mockResolvedValue([]);
    await renderWithClient(<Apply />);
    expect(await screen.findByText('redirect:/driver/dossier')).toBeTruthy();
  });
});
