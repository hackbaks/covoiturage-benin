import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('../src/api', () => ({
  DRIVER_VEHICLES_KEY: ['driver', 'vehicles-view'],
  getDriverForVehicles: jest.fn(),
  listMyVehicles: jest.fn(),
  listCancelledTrips: jest.fn(),
  listSuspensionCancelledTrips: jest.fn(),
  getVehicle: jest.fn(),
  vehicleVerification: jest.fn(),
  updateVehicle: jest.fn(),
  vehiclePhotoUploadUrl: jest.fn(),
  addVehiclePhotos: jest.fn(),
  removeVehiclePhoto: jest.fn(),
  createVehicle: jest.fn(),
  documentUploadUrl: jest.fn(),
  registerDocument: jest.fn(),
  httpStatus: jest.fn(() => null),
  apiErrorMessage: jest.fn((e: unknown) => (e as Error).message),
}));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import Suspended from '../app/driver/suspendu';
import CancelledTrips from '../app/driver/trips-annules';
import Vehicles from '../app/driver/vehicles';
import VehicleNew from '../app/driver/vehicle-new';
import { renderWithClient } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { router } = routerModule as unknown as { router: { push: jest.Mock; replace: jest.Mock } };

const vehicle = { id: 'v1', plate: 'BB 1234 RB', brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3, active: true, verification: 'VERIFIED' };
const driver = (over: Record<string, unknown> = {}) => ({
  userId: 'u', status: 'APPROVED', suspended: false, suspendedFor: null, documents: [], vehicles: [vehicle],
  eligibility: { eligible: false, reasons: [], vehicles: [{ vehicleId: 'v1', plate: 'BB 1234 RB', publishable: false, reasons: [] }] }, ...over,
});

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  router.push.mockClear();
  router.replace.mockClear();
});

describe('B10 mes véhicules', () => {
  it('affiche la pastille d’état et ce qu’il faut corriger, et ouvre la fiche', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver());
    api.listMyVehicles.mockResolvedValue([vehicle]);
    await renderWithClient(<Vehicles />);
    expect(await screen.findByText('Pièces manquantes')).toBeTruthy();
    expect(screen.getByText(/Carte grise manquante/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Véhicule Toyota Corolla'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/driver/vehicle/[id]', params: { id: 'v1' } });
  });

  it('marque le véhicule bloqué quand le compte l’est, avec le lien vers le compte', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver({ status: 'SUSPENDED', suspended: true, suspendedFor: 'ADMIN' }));
    api.listMyVehicles.mockResolvedValue([vehicle]);
    await renderWithClient(<Vehicles />);
    expect(await screen.findByText('Bloqué')).toBeTruthy();
    await fireEvent.press(screen.getByText('Voir mon compte'));
    expect(router.push).toHaveBeenCalledWith('/driver/suspendu');
  });

  it('propose de réessayer après une erreur réseau', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver({ vehicles: [] }));
    api.listMyVehicles.mockRejectedValueOnce(new Error('Réseau indisponible')).mockResolvedValue([]);
    await renderWithClient(<Vehicles />);
    expect(await screen.findByText('Réseau indisponible')).toBeTruthy();
    await fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByText('Aucun véhicule')).toBeTruthy();
  });
});

describe('B5 compte suspendu', () => {
  it('donne la cause, les pièces expirées et les actions', async () => {
    api.getDriverForVehicles.mockResolvedValue(
      driver({ status: 'EXPIRED', suspended: true, suspendedFor: 'DOCUMENT_EXPIRED', documents: [{ id: 'x', type: 'INSURANCE', status: 'VERIFIED', expiresAt: '2025-02-15T12:00:00Z', reviewNote: null, vehicleId: 'v1' }] }),
    );
    await renderWithClient(<Suspended />);
    expect(await screen.findByText(/Pièce expirée : compte bloqué/)).toBeTruthy();
    expect(screen.getByText('Assurance (BB 1234 RB) : expirée le 15/02/2025')).toBeTruthy();
    await fireEvent.press(screen.getByText('Voir mes trajets annulés'));
    expect(router.push).toHaveBeenCalledWith('/driver/trips-annules');
    await fireEvent.press(screen.getByText('Contacter le support'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/incident/new', params: { category: 'OTHER' } });
  });

  it('affiche la date, le motif et le bilan des trajets annulés avec les frais restitués', async () => {
    api.getDriverForVehicles.mockResolvedValue(
      driver({ status: 'SUSPENDED', suspended: true, suspendedFor: 'ADMIN', suspendedAt: '2026-02-15T12:00:00Z', suspensionReason: 'Signalements répétés', cancelledTrips: { count: 3, refundedPassengers: 5, refundedXof: 12500 } }),
    );
    await renderWithClient(<Suspended />);
    expect(await screen.findByText('Suspendu le 15/02/2026')).toBeTruthy();
    expect(screen.getByText('Motif : Signalements répétés')).toBeTruthy();
    expect(screen.getByText(/3 trajets annulés/)).toBeTruthy();
    expect(screen.getByText(/5 passagers remboursés/)).toBeTruthy();
    expect(screen.getByText(/Frais restitués : 12\s500\sFCFA/)).toBeTruthy();
  });

  it('sans motif ni date : rien n’est inventé', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver({ status: 'SUSPENDED', suspended: true, suspendedFor: 'ADMIN', suspendedAt: null, suspensionReason: null, cancelledTrips: { count: 0, refundedPassengers: 0, refundedXof: 0 } }));
    await renderWithClient(<Suspended />);
    expect(await screen.findByText(/Aucun trajet à venir n’a été annulé/)).toBeTruthy();
    expect(screen.queryByText(/Motif/)).toBeNull();
    expect(screen.queryByText(/Suspendu le/)).toBeNull();
  });

  it('erreur réseau avec « Réessayer »', async () => {
    api.getDriverForVehicles.mockRejectedValueOnce(new Error('Réseau indisponible')).mockResolvedValue(driver());
    await renderWithClient(<Suspended />);
    expect(await screen.findByText('Réseau indisponible')).toBeTruthy();
    await fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByText('Ton compte n’est pas suspendu')).toBeTruthy();
  });

  it('indique que le compte n’est pas suspendu quand ce n’est pas le cas', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver());
    await renderWithClient(<Suspended />);
    expect(await screen.findByText('Ton compte n’est pas suspendu')).toBeTruthy();
  });
});

describe('B6 trajets annulés par blocage', () => {
  const cancelled = (over: Record<string, unknown> = {}) => ({
    id: 't1', originLabel: 'Cotonou', destinationLabel: 'Parakou', departureAt: '2026-07-01T06:30:00Z', status: 'CANCELLED', seatsTotal: 3, seatsAvailable: 3, fareXof: 5000, vehicleId: 'v1',
    cancelReason: 'DRIVER_SUSPENDED', cancelledAt: '2026-06-20T08:00:00Z', refundedPassengers: 2, refundedXof: 10000, ...over,
  });

  it('montre la cause, la date et les passagers remboursés', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver());
    api.listSuspensionCancelledTrips.mockResolvedValue([cancelled(), cancelled({ id: 't2', cancelReason: 'DOCUMENT_EXPIRED', refundedPassengers: 0, refundedXof: 0 })]);
    await renderWithClient(<CancelledTrips />);
    expect(await screen.findAllByText('Cotonou → Parakou')).toHaveLength(2);
    expect(screen.getByText('Trajets annulés par blocage')).toBeTruthy();
    expect(screen.getByText('Annulé : compte suspendu')).toBeTruthy();
    expect(screen.getByText('Annulé : pièce expirée')).toBeTruthy();
    expect(screen.getByText(/2 passagers remboursés · Frais restitués : 10\s000\sFCFA/)).toBeTruthy();
    expect(screen.getByText('Aucun passager à rembourser')).toBeTruthy();
    expect(screen.getAllByText('Véhicule BB 1234 RB')).toHaveLength(2);
    await fireEvent.press(screen.getAllByText('Voir les détails du trajet')[0]);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/driver/trip/[id]', params: { id: 't1' } });
  });

  it('affiche l’état vide (les annulations volontaires n’y figurent pas)', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver());
    api.listSuspensionCancelledTrips.mockResolvedValue([]);
    await renderWithClient(<CancelledTrips />);
    expect(await screen.findByText('Aucun trajet annulé par blocage')).toBeTruthy();
  });

  it('erreur réseau avec « Réessayer »', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver());
    api.listSuspensionCancelledTrips.mockRejectedValueOnce(new Error('Réseau indisponible')).mockResolvedValue([]);
    await renderWithClient(<CancelledTrips />);
    expect(await screen.findByText('Réseau indisponible')).toBeTruthy();
    await fireEvent.press(screen.getByText('Réessayer'));
    expect(await screen.findByText('Aucun trajet annulé par blocage')).toBeTruthy();
  });
});

describe('B11 ajouter un véhicule', () => {
  it('refuse des informations incomplètes puis avance jusqu’au récapitulatif et enregistre', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver());
    api.createVehicle.mockResolvedValue({ id: 'new1' });
    await renderWithClient(<VehicleNew />);
    expect(screen.getByText('Étape 1 sur 4 · Informations')).toBeTruthy();
    await fireEvent.press(screen.getByText('Continuer'));
    expect(await screen.findByText(/Plaque invalide/)).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Plaque d’immatriculation'), 'AB 4321 RB');
    await fireEvent.changeText(screen.getByLabelText('Marque'), 'Toyota');
    await fireEvent.changeText(screen.getByLabelText('Modèle'), 'Corolla');
    await fireEvent.changeText(screen.getByLabelText('Couleur'), 'Gris');
    await fireEvent.press(screen.getByText('Continuer'));
    expect(await screen.findByText('Étape 2 sur 4 · Photos')).toBeTruthy();
    await fireEvent.press(screen.getByText('Continuer'));
    expect(await screen.findByText('Étape 3 sur 4 · Pièces')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Assurance : date d’expiration (obligatoire)'), '01/01/2099');
    await fireEvent.press(screen.getByText('Continuer'));
    expect(await screen.findByText(/Assurance : choisis la photo/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Assurance : date d’expiration (obligatoire)'), '');
    await fireEvent.press(screen.getByText('Continuer'));
    expect(await screen.findByText('Étape 4 sur 4 · Récapitulatif')).toBeTruthy();
    expect(screen.getByText(/Il manque : carte grise, assurance/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Enregistrer le véhicule'));
    await waitFor(() => expect(api.createVehicle).toHaveBeenCalledWith({ plate: 'AB 4321 RB', brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3 }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/driver/vehicle/[id]', params: { id: 'new1' } }));
  });

  it('signale une plaque déjà enregistrée', async () => {
    api.getDriverForVehicles.mockResolvedValue(driver());
    api.createVehicle.mockRejectedValue(new Error('conflit'));
    api.httpStatus.mockReturnValue(409);
    await renderWithClient(<VehicleNew />);
    await fireEvent.changeText(screen.getByLabelText('Plaque d’immatriculation'), 'AB 4321 RB');
    await fireEvent.changeText(screen.getByLabelText('Marque'), 'Toyota');
    await fireEvent.changeText(screen.getByLabelText('Modèle'), 'Corolla');
    await fireEvent.changeText(screen.getByLabelText('Couleur'), 'Gris');
    for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByText('Continuer'));
    await fireEvent.press(await screen.findByText('Enregistrer le véhicule'));
    expect(await screen.findByText('Cette plaque est déjà enregistrée.')).toBeTruthy();
  });
});
