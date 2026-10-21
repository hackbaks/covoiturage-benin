import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null, DateTimePickerAndroid: { open: jest.fn() } }));
jest.mock('../src/driver/useTripTracking', () => ({ useTripTracking: () => 'off' }));
jest.mock('../src/api', () => {
  const base = require('../test-utils/setup').createApiMock();
  for (const n of ['listActiveCountries', 'getFarePolicy', 'listOpenCorridors', 'getMeV2']) base[n] = jest.fn();
  return base;
});

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import DriverTrip from '../app/driver/trip/[id]';
import TripEdit from '../app/driver/trip-edit/[id]';
import { TripForm } from '../src/trips/TripForm';
import { future, renderWithClient } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { useLocalSearchParams } = routerModule as unknown as { useLocalSearchParams: jest.Mock };
const country = { id: 'c1', isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo' };
const corridor = { id: 'k1', displayOrder: 0, maxFareXof: 3500, origin: { id: 'a', name: 'Cotonou', slug: 'cotonou', lat: 0, lng: 0 }, destination: { id: 'b', name: 'Porto-Novo', slug: 'porto-novo', lat: 0, lng: 0 } };

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  api.getCommissionConfig.mockResolvedValue({ commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentsEnabled: true });
  api.listActiveCountries.mockResolvedValue([country]);
  api.getFarePolicy.mockResolvedValue({ enabled: true, perKmXof: 50, marginPct: 10 });
  api.listOpenCorridors.mockResolvedValue([corridor]);
  api.getMeV2.mockResolvedValue({ id: 'me', countryId: 'c1', autoAccept: true, country });
});

const vehicles = [{ id: 'v1', brand: 'Toyota', model: 'Yaris', seats: 3 }];

describe('B7 — formulaire de création', () => {
  it('envoie le mode de réservation choisi (défaut : confirmation immédiate)', async () => {
    const onSubmit = jest.fn();
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={onSubmit} />);
    expect(screen.getByText('Confirmation immédiate')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sur demande'));
    expect(screen.getByText('Le conducteur examine chaque demande et la confirme ou la refuse.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Publier le trajet'));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ bookingMode: 'MANUAL', corridorId: null });
  });

  it('le mode par défaut vient du profil : acceptation automatique désactivée = sur demande', async () => {
    api.getMeV2.mockResolvedValue({ id: 'me', countryId: 'c1', autoAccept: false, country });
    const onSubmit = jest.fn();
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={onSubmit} />);
    expect(await screen.findByText('Le conducteur examine chaque demande et la confirme ou la refuse.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Publier le trajet'));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ bookingMode: 'MANUAL' });
  });

  it('le pays du profil donne la devise, même avec plusieurs pays ouverts', async () => {
    const togo = { ...country, id: 'c2', isoCode: 'GH', name: 'Ghana', currencyCode: 'GHS' };
    api.listActiveCountries.mockResolvedValue([togo, country]);
    api.getMeV2.mockResolvedValue({ id: 'me', countryId: 'c2', autoAccept: true, country: togo });
    api.getFarePolicy.mockResolvedValue({ enabled: false, perKmXof: null, marginPct: 0, corridorsRequired: false, currencyCode: 'GHS' });
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={jest.fn()} />);
    expect(await screen.findByLabelText('Prix par passager (GHS)')).toBeTruthy();
    await waitFor(() => expect(api.getFarePolicy).toHaveBeenCalledWith('c2'));
  });

  it('corridor obligatoire : pas de détection automatique, publication bloquée sans choix', async () => {
    api.getFarePolicy.mockResolvedValue({ enabled: true, perKmXof: 50, marginPct: 10, corridorsRequired: true, currencyCode: 'XOF' });
    const onSubmit = jest.fn();
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={onSubmit} />);
    expect(await screen.findByText('Corridor (obligatoire)')).toBeTruthy();
    expect(screen.queryByText('Détection automatique')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Publier le trajet'));
    expect(screen.getByText('Choisis le corridor de ton trajet.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Cotonou → Porto-Novo'));
    await fireEvent.press(screen.getByLabelText('Publier le trajet'));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ corridorId: 'k1' });
  });

  it('corridor facultatif : « Détection automatique » proposée', async () => {
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={jest.fn()} />);
    expect(await screen.findByText('Détection automatique')).toBeTruthy();
  });

  it('propose le corridor et affiche le maximum autorisé du corridor choisi', async () => {
    const onSubmit = jest.fn();
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={onSubmit} />);
    await fireEvent.press(await screen.findByText('Cotonou → Porto-Novo'));
    expect(await screen.findByText(/Maximum autorisé : 3\s500 FCFA/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Publier le trajet'));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ corridorId: 'k1' });
  });

  it('sans corridor ouvert ni plafond : ni sélecteur ni maximum', async () => {
    api.listOpenCorridors.mockResolvedValue([]);
    api.getFarePolicy.mockResolvedValue({ enabled: false, perKmXof: null, marginPct: 0 });
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={jest.fn()} />);
    await waitFor(() => expect(api.listOpenCorridors).toHaveBeenCalled());
    expect(screen.queryByText('Corridor')).toBeNull();
    expect(screen.queryByText(/Maximum autorisé/)).toBeNull();
  });

  it('dépassement du plafond : message de l’API sous le champ prix', async () => {
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} fareError={{ message: 'Le prix dépasse le maximum.', capXof: 3000 }} onSubmit={jest.fn()} />);
    expect(screen.getByText('Le prix dépasse le maximum.')).toBeTruthy();
    expect(await screen.findByText(/Maximum autorisé : 3\s000 FCFA/)).toBeTruthy();
  });

  it('le formulaire reste utilisable si les routes de politique échouent', async () => {
    api.listActiveCountries.mockRejectedValue(new Error('réseau'));
    await renderWithClient(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={jest.fn()} />);
    expect(screen.getByLabelText('Prix par passager (FCFA)')).toBeTruthy();
  });
});

describe('B8 — modification', () => {
  const trip = (over = {}) => ({ id: 't1', originLabel: 'A', destinationLabel: 'B', departureAt: future(600), seatsTotal: 3, seatsAvailable: 2, maxDetourMin: 10, fareXof: 500, notes: null, status: 'SCHEDULED', preferences: {}, bookingMode: 'AUTOMATIC', countryId: 'c1', currencyCode: 'XOF', corridorId: 'k1', ...over });

  it('change seulement le mode (prix et horaire non renvoyés) et précise que les réservations acceptées gardent leur mode', async () => {
    useLocalSearchParams.mockReturnValue({ id: 't1' });
    api.getTrip.mockResolvedValue(trip());
    api.listMyVehicles.mockResolvedValue([]);
    api.updateTrip.mockResolvedValue({});
    await renderWithClient(<TripEdit />);
    expect(await screen.findByText(/gardent leur mode/)).toBeTruthy();
    expect(await screen.findByText(/Corridor : Cotonou → Porto-Novo/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Sur demande'));
    await fireEvent.press(screen.getByLabelText('Enregistrer les modifications'));
    await waitFor(() => expect(api.updateTrip).toHaveBeenCalled());
    const body = api.updateTrip.mock.calls[0][1];
    expect(body).toMatchObject({ bookingMode: 'MANUAL', seats: 3 });
    expect(body).not.toHaveProperty('fareXof');
    expect(body).not.toHaveProperty('departureAt');
  });
});

describe('B9 — détail conducteur', () => {
  const trip = (over = {}) => ({ id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: future(600), seatsTotal: 3, seatsAvailable: 2, maxDetourMin: 10, fareXof: 2500, notes: null, status: 'SCHEDULED', bookingMode: 'MANUAL', ...over });
  const pending = { id: 'b1', status: 'PENDING', seats: 1, pickupLabel: null, dropoffLabel: null, expiresAt: null, createdAt: '', passenger: { id: 'p1', firstName: 'Alain' } };

  it('mode sur demande : badge, places restantes, demande avec confiance, accepter', async () => {
    useLocalSearchParams.mockReturnValue({ id: 't1' });
    api.getTrip.mockResolvedValue(trip());
    api.tripBookings.mockResolvedValue([pending]);
    api.ratingSummary.mockResolvedValue({ average: 4.5, count: 4, distribution: {}, criteria: {}, recentComments: [] });
    api.acceptBooking.mockResolvedValue({});
    await renderWithClient(<DriverTrip />);
    expect(await screen.findByText('Sur demande')).toBeTruthy();
    expect(screen.getByText(/2 places restantes/)).toBeTruthy();
    // Titre de section + compteur dans une pastille ronde (maquette) : le libellé accessible garde « (1) ».
    expect(await screen.findByLabelText('Demandes en attente (1)')).toBeTruthy();
    expect(screen.getByText('Demandes en attente')).toBeTruthy();
    await waitFor(() => expect(api.ratingSummary).toHaveBeenCalledWith('p1'));
    await fireEvent.press(screen.getByLabelText('Accepter'));
    await waitFor(() => expect(api.acceptBooking.mock.calls[0][0]).toBe('b1'));
    expect(screen.getByLabelText('Refuser')).toBeTruthy();
    expect(screen.getByLabelText('Démarrer le trajet')).toBeTruthy();
    expect(screen.getByLabelText('Annuler le trajet')).toBeTruthy();
  });

  it('mode sur demande sans demande : message vide ; confirmation immédiate : pas de section demandes', async () => {
    useLocalSearchParams.mockReturnValue({ id: 't1' });
    api.getTrip.mockResolvedValue(trip());
    api.tripBookings.mockResolvedValue([]);
    const { unmount } = await renderWithClient(<DriverTrip />);
    expect(await screen.findByText('Aucune demande en attente.')).toBeTruthy();
    unmount();
    api.getTrip.mockResolvedValue(trip({ bookingMode: 'AUTOMATIC' }));
    await renderWithClient(<DriverTrip />);
    expect(await screen.findByText('Confirmation immédiate')).toBeTruthy();
    expect(screen.queryByText('Aucune demande en attente.')).toBeNull();
  });
});
