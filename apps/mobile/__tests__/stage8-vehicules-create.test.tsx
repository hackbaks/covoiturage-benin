import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({ id: 'v1' }) }));
jest.mock('../src/api', () => ({
  DRIVER_VEHICLES_KEY: ['driver', 'vehicles-view'],
  getDriverForVehicles: jest.fn(),
  getVehicle: jest.fn(),
  vehicleVerification: jest.fn(),
  updateVehicle: jest.fn(),
  vehiclePhotoUploadUrl: jest.fn(),
  addVehiclePhotos: jest.fn(),
  removeVehiclePhoto: jest.fn(),
  createVehicle: jest.fn(),
  documentUploadUrl: jest.fn(),
  registerDocument: jest.fn(),
  apiErrorMessage: jest.fn((e: unknown) => (e as Error).message),
}));
jest.mock('../src/lib/files', () => ({ ...jest.requireActual('../src/lib/files'), uploadImage: jest.fn(async () => 'key-1'), pickImage: jest.fn() }));

import * as apiModule from '../src/api';
import VehicleScreen from '../app/driver/vehicle/[id]';
import { newProgress, StepError, submitNewVehicle } from '../src/vehicles/create';
import { renderWithClient } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const file = { uri: 'file://a.jpg', mimeType: 'image/jpeg' as const, name: 'a.jpg' };
const input = { info: { plate: 'AB 1', brand: 'T', model: 'C', color: 'G', seats: 3 }, photos: [file], documents: [{ type: 'INSURANCE' as const, file, expiresAt: new Date('2099-01-01T00:00:00Z') }] };

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
});

describe('enregistrement d’un véhicule', () => {
  it('crée, envoie les photos puis dépose la pièce sur le véhicule', async () => {
    api.createVehicle.mockResolvedValue({ id: 'v9' });
    api.addVehiclePhotos.mockResolvedValue({});
    api.registerDocument.mockResolvedValue({});
    const id = await submitNewVehicle(input, newProgress());
    expect(id).toBe('v9');
    expect(api.addVehiclePhotos).toHaveBeenCalledWith('v9', ['key-1']);
    expect(api.registerDocument).toHaveBeenCalledWith({ type: 'INSURANCE', storageKey: 'key-1', vehicleId: 'v9', expiresAt: '2099-01-01T00:00:00.000Z' });
  });

  it('après un échec de pièce, une relance ne recrée ni le véhicule ni les photos', async () => {
    api.createVehicle.mockResolvedValue({ id: 'v9' });
    api.addVehiclePhotos.mockResolvedValue({});
    api.registerDocument.mockRejectedValueOnce(new Error('hors ligne')).mockResolvedValue({});
    const progress = newProgress();
    await expect(submitNewVehicle(input, progress)).rejects.toBeInstanceOf(StepError);
    await submitNewVehicle(input, progress);
    expect(api.createVehicle).toHaveBeenCalledTimes(1);
    expect(api.addVehiclePhotos).toHaveBeenCalledTimes(1);
    expect(api.registerDocument).toHaveBeenCalledTimes(2);
  });
});

describe('B10 fiche véhicule', () => {
  it('montre l’état et le formulaire de la pièce à corriger', async () => {
    const v = { id: 'v1', plate: 'BB 1', brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3, active: true, verification: 'VERIFIED', verified: true, photos: [] };
    api.getVehicle.mockResolvedValue(v);
    api.vehicleVerification.mockResolvedValue({ photoCount: 1 });
    api.getDriverForVehicles.mockResolvedValue({
      userId: 'u', status: 'APPROVED', suspended: false, suspendedFor: null, vehicles: [v], eligibility: { eligible: false, reasons: [] },
      documents: [{ id: 'd1', type: 'VEHICLE_REGISTRATION', status: 'VERIFIED', expiresAt: null, reviewNote: null, vehicleId: 'v1' }, { id: 'd2', type: 'INSURANCE', status: 'VERIFIED', expiresAt: '2025-02-15T12:00:00Z', reviewNote: null, vehicleId: 'v1' }],
    });
    await renderWithClient(<VehicleScreen />);
    expect(await screen.findByText('Pièce expirée')).toBeTruthy();
    expect(screen.getByText('Assurance expirée le 15/02/2025')).toBeTruthy();
    await fireEvent.press(screen.getByText('Envoyer la pièce'));
    expect(await screen.findByText('Choisis d’abord la photo de la pièce.')).toBeTruthy();
    await waitFor(() => expect(api.registerDocument).not.toHaveBeenCalled());
  });
});
