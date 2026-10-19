import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null, DateTimePickerAndroid: { open: jest.fn() } }));
jest.mock('../src/api', () => require('../test-utils/setup').createApiMock());
jest.mock('../src/auth/store', () => ({
  useAuth: (select?: (s: unknown) => unknown) => {
    const s = { user: { id: '66666666-6666-4666-8666-666666666666', firstName: 'Koffi', lastName: null, phone: '+2290197000000', identityStatus: 'VERIFIED', identityVerified: true }, signOut: jest.fn() };
    return select ? select(s) : s;
  },
}));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import Home from '../app/(tabs)/index';
import Profile from '../app/(tabs)/profile';
import Drive from '../app/(tabs)/drive';
import Incidents from '../app/incident/index';
import Search from '../app/search';
import TripEdit from '../app/driver/trip-edit/[id]';
import TripNew from '../app/driver/trip-new';
import { future, renderWithClient, reservation } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { router, useLocalSearchParams } = routerModule as unknown as { router: { push: jest.Mock; replace: jest.Mock; back: jest.Mock }; useLocalSearchParams: jest.Mock };

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  for (const m of [router.push, router.replace, router.back]) m.mockClear();
});

describe('accueil', () => {
  it('rappelle le paiement en attente, compte les notifications non lues et ouvre la cloche', async () => {
    api.reservationHistory.mockResolvedValue({ total: 2, take: 50, skip: 0, items: [reservation({ id: 'due', status: 'AWAITING_PAYMENT', expiresAt: future(9) }), reservation({ id: 'ok' })] });
    api.listNotifications.mockResolvedValue([{ id: 'n', type: 'X', title: 't', body: '', payload: {}, readAt: null, archivedAt: null, createdAt: '' }]);
    api.getDriver.mockResolvedValue(null);
    await renderWithClient(<Home />);
    expect(await screen.findByText('Paiement en attente')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Payer ma réservation'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/payment/[bookingId]', params: { bookingId: 'due' } });
    await fireEvent.press(await screen.findByLabelText('Notifications, 1 non lue'));
    expect(router.push).toHaveBeenCalledWith('/notifications');
    expect(screen.getByText('Prochain trajet')).toBeTruthy();
  });
});

describe('profil et conduire', () => {
  it('profil : badge d’identité vérifiée et accès aux nouveaux écrans', async () => {
    api.getReputation.mockResolvedValue({ rating: 4.8, ratingCount: 3, completedTripsAsDriver: 1, completedTripsAsPassenger: 2, comments: [] });
    await renderWithClient(<Profile />);
    expect(screen.getByText('Identité vérifiée')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Voir ma vérification'));
    expect(router.push).toHaveBeenCalledWith('/identity');
    await fireEvent.press(screen.getByLabelText('Mes évaluations'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ratings/[userId]', params: { userId: '66666666-6666-4666-8666-666666666666' } });
    await fireEvent.press(screen.getByLabelText('Transactions'));
    expect(router.push).toHaveBeenCalledWith('/transactions');
    await fireEvent.press(screen.getByLabelText('Mes signalements'));
    expect(router.push).toHaveBeenCalledWith('/incident');
  });

  it('conduire : accès aux trajets, véhicules et reversements', async () => {
    api.getDriver.mockResolvedValue({ userId: '66666666-6666-4666-8666-666666666666', verificationStatus: 'VERIFIED', rejectionReason: null, suspended: false, documents: [], vehicles: [], eligibility: { eligible: true, reasons: [] } });
    api.listMyTrips.mockResolvedValue({ total: 0, items: [] });
    api.myRecurring = jest.fn();
    await renderWithClient(<Drive />);
    await fireEvent.press(await screen.findByLabelText('Mes trajets et revenus'));
    expect(router.push).toHaveBeenCalledWith('/driver/trips');
    await fireEvent.press(screen.getByLabelText('Mes véhicules'));
    expect(router.push).toHaveBeenCalledWith('/driver/vehicles');
    await fireEvent.press(screen.getByLabelText('Mes reversements'));
    expect(router.push).toHaveBeenCalledWith('/payouts');
  });
});

describe('signalements', () => {
  it('liste et création', async () => {
    api.listIncidents.mockResolvedValue([{ id: '33333333-3333-4333-8333-333333333333', category: 'FRAUD', severity: 'LOW', status: 'OPEN', description: 'x'.repeat(200), createdAt: '2026-01-01T10:00:00Z' }]);
    await renderWithClient(<Incidents />);
    expect(await screen.findByText('Reçu')).toBeTruthy();
    expect(screen.getByText(`${'x'.repeat(117)}…`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Signalement Fraude présumée'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/incident/[id]', params: { id: '33333333-3333-4333-8333-333333333333' } });
    await fireEvent.press(screen.getByLabelText('Nouveau signalement'));
    expect(router.push).toHaveBeenCalledWith('/incident/new');
  });
});

describe('recherche : recherches sauvegardées', () => {
  const saved = { id: 's1', name: null, createdAt: '', criteria: { origin: { lat: 6.3, lng: 2.4 }, destination: { lat: 6.5, lng: 2.6 }, originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', seats: 2, radiusM: 1500, alerts: true, filters: {} } };

  it('relance et supprime', async () => {
    api.listSavedSearches.mockResolvedValue([saved]);
    api.deleteSavedSearch.mockResolvedValue(undefined);
    await renderWithClient(<Search />);
    expect(await screen.findByText('Cotonou → Porto-Novo')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Relancer'));
    expect(router.push.mock.calls[0][0]).toMatchObject({ pathname: '/results', params: { oLabel: 'Cotonou', dLabel: 'Porto-Novo', seats: '2' } });
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await waitFor(() => expect(api.deleteSavedSearch).toHaveBeenCalledWith('s1'));
  });

  it('le bouton Chercher reste inactif sans lieux choisis', async () => {
    api.listSavedSearches.mockResolvedValue([]);
    await renderWithClient(<Search />);
    expect(screen.getByLabelText('Chercher').props.accessibilityState.disabled).toBe(true);
  });
});

describe('modification et création de trajet', () => {
  it('modifie un trajet publié avec un prix libre', async () => {
    useLocalSearchParams.mockReturnValue({ id: '11111111-1111-4111-8111-111111111111' });
    api.getCommissionConfig.mockResolvedValue({ commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentsEnabled: true });
    api.getTrip.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', originLabel: 'A', destinationLabel: 'B', departureAt: future(600), seatsTotal: 3, seatsAvailable: 3, maxDetourMin: 10, fareXof: 500, notes: null, status: 'SCHEDULED', preferences: { pets: true } });
    api.listMyVehicles.mockResolvedValue([]);
    api.updateTrip.mockResolvedValue({});
    await renderWithClient(<TripEdit />);
    await fireEvent.changeText(await screen.findByLabelText('Prix par passager (FCFA)'), '0');
    await fireEvent.press(screen.getByLabelText('Enregistrer les modifications'));
    await waitFor(() => expect(api.updateTrip).toHaveBeenCalled());
    expect(api.updateTrip.mock.calls[0][1]).toMatchObject({ fareXof: 0, seats: 3, preferences: { pets: true } });
    expect(router.back).toHaveBeenCalled();
  });

  it('un trajet terminé ne se modifie plus', async () => {
    useLocalSearchParams.mockReturnValue({ id: '11111111-1111-4111-8111-111111111111' });
    api.getTrip.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', status: 'COMPLETED', originLabel: 'A', destinationLabel: 'B', departureAt: future(1), seatsTotal: 1, seatsAvailable: 1, maxDetourMin: 5, fareXof: 0 });
    api.listMyVehicles.mockResolvedValue([]);
    await renderWithClient(<TripEdit />);
    expect(await screen.findByText(/ne peut plus être modifié/)).toBeTruthy();
  });

  it('création : sans véhicule, invite à en ajouter un', async () => {
    api.getDriver.mockResolvedValue({ vehicles: [] });
    await renderWithClient(<TripNew />);
    await fireEvent.press(await screen.findByLabelText('Ajouter un véhicule'));
    expect(router.push).toHaveBeenCalledWith('/driver/vehicle-new');
  });

  it('création : valide avant d’appeler le serveur', async () => {
    api.getDriver.mockResolvedValue({ vehicles: [{ id: '44444444-4444-4444-8444-444444444444', brand: 'Toyota', model: 'Yaris', seats: 3 }] });
    api.getCommissionConfig.mockResolvedValue({ commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentsEnabled: true });
    await renderWithClient(<TripNew />);
    await fireEvent.press(await screen.findByLabelText('Publier le trajet'));
    expect(await screen.findByText(/Choisis le départ et la destination/)).toBeTruthy();
    expect(api.createTripV2).not.toHaveBeenCalled();
  });
});
