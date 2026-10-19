import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert, Share } from 'react-native';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file://a.jpg', mimeType: 'image/jpeg', fileName: 'a.jpg', fileSize: 1000 }] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: false, assets: [{ uri: 'file://a.jpg', mimeType: 'image/jpeg', fileName: 'a.jpg', fileSize: 1000 }] })),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null, DateTimePickerAndroid: { open: jest.fn() } }));
jest.mock('../src/api', () => require('../test-utils/setup').createApiMock());
jest.mock('../src/auth/store', () => ({ useAuth: (select?: (s: unknown) => unknown) => { const s = { user: { id: '66666666-6666-4666-8666-666666666666', phone: '+2290197000000', identityStatus: 'NONE' } }; return select ? select(s) : s; } }));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import DriverTrips, { grossEstimate } from '../app/driver/trips';
import DriverCancel, { affectedPassengers } from '../app/driver/cancel/[id]';
import VehicleScreen from '../app/driver/vehicle/[id]';
import Vehicles from '../app/driver/vehicles';
import Identity, { isOwnerView } from '../app/identity';
import NewIncident from '../app/incident/new';
import IncidentDetail from '../app/incident/[id]';
import Notifications, { isUnread } from '../app/notifications';
import NotificationPreferencesScreen, { quietHoursError } from '../app/notifications/preferences';
import Ratings from '../app/ratings/[userId]';
import Replacement from '../app/replacement/[bookingId]';
import Review, { criteriaFor } from '../app/review/[bookingId]';
import Transactions, { periodStart } from '../app/transactions';
import Payouts from '../app/payouts';
import LegalScreen from '../app/legal/[document]';
import { TripForm } from '../src/trips/TripForm';
import { FarePreview } from '../src/trips/FarePreview';
import { TabBarButton } from '../src/ui/TabBarButton';
import { MIN_TOUCH } from '../src/ui/theme';
import { lightTheme } from '../src/design/tokens.generated';
import { future, quote, renderWithClient, reservation } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { router, useLocalSearchParams } = routerModule as unknown as { router: { push: jest.Mock; replace: jest.Mock }; useLocalSearchParams: jest.Mock };
const NBSP = ' ';

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  router.push.mockClear();
  router.replace.mockClear();
});

describe('publication : formulaire de trajet', () => {
  it('le prix est libre : aucun plafond ni montant recommandé, aperçu de la commission lue côté serveur', async () => {
    api.getCommissionConfig.mockResolvedValue({ commission: { mode: 'PERCENT', value: 12, chargedTo: 'DRIVER' }, paymentsEnabled: true });
    const onSubmit = jest.fn();
    await renderWithClient(<TripForm mode="create" vehicles={[{ id: '44444444-4444-4444-8444-444444444444', brand: 'Toyota', model: 'Yaris', seats: 3 }]} error={null} busy={false} onSubmit={onSubmit} />);
    expect(screen.getByText(/sans minimum ni maximum/)).toBeTruthy();
    expect(screen.queryByText(/plafond/i)).toBeNull();
    expect(screen.queryByText(/recommandé/i)).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Prix par passager (FCFA)'), '1000');
    expect(await screen.findByText(`Le passager paie 1 000${NBSP}FCFA, tu reçois 880${NBSP}FCFA après commission (12 %).`)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Prix par passager (FCFA)'), '0');
    expect(await screen.findByText(/Trajet gratuit/)).toBeTruthy();
  });

  it('transmet l’état et le mode (brouillon ou publication)', async () => {
    api.getCommissionConfig.mockResolvedValue({ commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentsEnabled: true });
    const onSubmit = jest.fn();
    await renderWithClient(<TripForm mode="create" vehicles={[{ id: '44444444-4444-4444-8444-444444444444', brand: 'Toyota', model: 'Yaris', seats: 3 }]} error="Oups" busy={false} onSubmit={onSubmit} />);
    expect(screen.getByText('Oups')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Prix par passager (FCFA)'), '500');
    await fireEvent.press(screen.getByText('Fumeurs acceptés'));
    await fireEvent.press(screen.getByText('Musique douce'));
    await fireEvent.press(screen.getByLabelText('Enregistrer en brouillon'));
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ fare: '500', preferences: { smoking: true, music: 'LOW' }, vehicle: { id: '44444444-4444-4444-8444-444444444444', seats: 3 } }), true);
    await fireEvent.press(screen.getByText('Musique douce')); // second appui : préférence retirée
    await fireEvent.press(screen.getByLabelText('Publier le trajet'));
    expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ preferences: { smoking: true } }), false);
    await fireEvent.press(screen.getByLabelText('Ajouter une étape'));
    expect(screen.getByLabelText('Étape 1')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Trajet régulier (chaque semaine)'));
    expect(screen.getByText('Jours')).toBeTruthy();
    expect(screen.queryByLabelText('Enregistrer en brouillon')).toBeNull();
  });

  it('mode modification : pas d’itinéraire, bouton d’enregistrement', async () => {
    api.getCommissionConfig.mockResolvedValue({ commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentsEnabled: true });
    const onSubmit = jest.fn();
    await renderWithClient(<TripForm mode="edit" vehicles={[]} initial={{ fare: '700', seats: 2, notes: 'x' }} error={null} busy={false} onSubmit={onSubmit} />);
    expect(screen.queryByLabelText('Destination')).toBeNull();
    expect(screen.getByLabelText('Prix par passager (FCFA)').props.value).toBe('700');
    await fireEvent.press(screen.getByLabelText('Enregistrer les modifications'));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ fare: '700', declared: true }), false);
  });

  it('aperçu : invite à saisir, signale un montant invalide, tolère l’échec du serveur', async () => {
    api.getCommissionConfig.mockRejectedValue(new Error('x'));
    await renderWithClient(<FarePreview fare="" />);
    expect(screen.getByText(/Saisis un prix/)).toBeTruthy();
  });

  it('aperçu : montant invalide', async () => {
    api.getCommissionConfig.mockRejectedValue(new Error('x'));
    await renderWithClient(<FarePreview fare="12,5" />);
    expect(screen.getByText(/montant entier/)).toBeTruthy();
  });
});

describe('Mes trajets', () => {
  const item = (over: Record<string, unknown> = {}) => ({ id: '11111111-1111-4111-8111-111111111111', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: future(300), status: 'SCHEDULED', seatsTotal: 3, seatsAvailable: 1, fareXof: 1000, ...over });
  beforeEach(() => {
    api.listMyTrips.mockImplementation(async (q: { status?: string }) => ({ total: 1, take: 20, skip: 0, items: q.status === 'DRAFT' ? [item({ id: 'd1', status: 'DRAFT', fareXof: null })] : [item()] }));
    api.tripsHistory.mockResolvedValue({ total: 1, take: 20, skip: 0, items: [item({ id: 'p1', status: 'COMPLETED', passengerCount: 2, seatsBooked: 2 })] });
    api.myPayouts.mockResolvedValue({ upcomingXof: 1800, frozenXof: 0, paidXof: 5400, items: [], take: 1, skip: 0 });
  });

  it('à venir : ouvrir et modifier', async () => {
    await renderWithClient(<DriverTrips />);
    await screen.findByText(/Cotonou → Porto-Novo/);
    await fireEvent.press(screen.getByLabelText('Modifier'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/driver/trip-edit/[id]', params: { id: '11111111-1111-4111-8111-111111111111' } });
  });

  it('brouillons : publier ; passés : revenus et archivage', async () => {
    api.publishTrip.mockResolvedValue({});
    api.archiveTrip.mockResolvedValue({ archived: true });
    await renderWithClient(<DriverTrips />);
    await fireEvent.press(screen.getByText('Brouillons'));
    expect(await screen.findByText('prix à définir', { exact: false })).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Publier'));
    await waitFor(() => expect(api.publishTrip).toHaveBeenCalledWith('d1'));
    await fireEvent.press(screen.getByText('Passés'));
    expect(await screen.findByText(/Revenu brut estimé/)).toBeTruthy();
    expect(await screen.findByText(`5 400${NBSP}FCFA`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Archiver'));
    await waitFor(() => expect(api.archiveTrip).toHaveBeenCalledWith('p1'));
  });

  it('suppression avec confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    api.deleteTrip.mockResolvedValue({ deleted: true, archived: false });
    await renderWithClient(<DriverTrips />);
    await screen.findByText(/Cotonou → Porto-Novo/);
    await fireEvent.press(screen.getByLabelText('Supprimer'));
    await waitFor(() => expect(api.deleteTrip).toHaveBeenCalledWith('11111111-1111-4111-8111-111111111111'));
    alert.mockRestore();
  });

  it('état vide', async () => {
    api.listMyTrips.mockResolvedValue({ total: 0, take: 20, skip: 0, items: [] });
    await renderWithClient(<DriverTrips />);
    expect(await screen.findByText('Aucun trajet à venir')).toBeTruthy();
    expect(grossEstimate({ status: 'COMPLETED', fareXof: 500, seatsBooked: 3 })).toBe(1500);
    expect(grossEstimate({ status: 'SCHEDULED', fareXof: 500, seatsBooked: 3 })).toBeNull();
  });
});

describe('annulation par le conducteur', () => {
  it('avertit, compte les passagers concernés puis annule', async () => {
    useLocalSearchParams.mockReturnValue({ id: '11111111-1111-4111-8111-111111111111' });
    api.getTrip.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', originLabel: 'A', destinationLabel: 'B', departureAt: future(60), status: 'SCHEDULED' });
    api.tripBookings.mockResolvedValue([{ id: 'b', status: 'ACCEPTED', seats: 2 }, { id: 'c', status: 'PENDING', seats: 1 }, { id: 'd', status: 'REJECTED', seats: 4 }]);
    api.cancelTrip.mockResolvedValue({ cancelled: true, notified: 2 });
    await renderWithClient(<DriverCancel />);
    expect(await screen.findByText(/pénalise fortement/)).toBeTruthy();
    expect(await screen.findByText(/2 réservation\(s\) \(3 place\(s\)\)/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Confirmer l’annulation du trajet'));
    expect(await screen.findByText(/2 passager\(s\) prévenu\(s\)/)).toBeTruthy();
    expect(affectedPassengers([])).toEqual({ bookings: 0, seats: 0 });
  });
});

describe('remplacement', () => {
  const offer = { id: 'o1', tripId: 't2', status: 'OFFERED', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: future(100), seatsAvailable: 2, fareXof: 800, driverFirstName: 'Kossi', driverRating: 4.2 };
  beforeEach(() => useLocalSearchParams.mockReturnValue({ bookingId: '22222222-2222-4222-8222-222222222222' }));

  it('accepter une alternative', async () => {
    api.searchAlternatives.mockResolvedValue([offer]);
    api.transferReservation.mockResolvedValue({});
    await renderWithClient(<Replacement />);
    expect(await screen.findByText('1 proposition')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Accepter ce trajet'));
    expect(await screen.findByText(/basculé\(e\)/)).toBeTruthy();
    expect(api.transferReservation).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', 'o1');
  });

  it('demander le remboursement (avec confirmation) et contacter le support', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    api.searchAlternatives.mockResolvedValue([]);
    api.requestReplacementRefund.mockResolvedValue({});
    await renderWithClient(<Replacement />);
    expect(await screen.findByText('Aucune alternative trouvée')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Contacter le support'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/incident/new', params: { bookingId: '22222222-2222-4222-8222-222222222222', category: 'BOOKING_DISPUTE' } });
    await fireEvent.press(screen.getByLabelText('Demander le remboursement'));
    expect(await screen.findByText(/Remboursement intégral demandé/)).toBeTruthy();
    alert.mockRestore();
  });

  it('affiche l’erreur d’un transfert refusé', async () => {
    api.searchAlternatives.mockResolvedValue([offer]);
    api.transferReservation.mockRejectedValue(new Error('Plus de places'));
    await renderWithClient(<Replacement />);
    await fireEvent.press(await screen.findByLabelText('Accepter ce trajet'));
    expect(await screen.findByText('Plus de places')).toBeTruthy();
  });
});

describe('notifications', () => {
  const n = (over: Record<string, unknown> = {}) => ({ id: 'n1', type: 'PAYMENT_CONFIRMED', title: 'Paiement confirmé', body: 'Merci', payload: { bookingId: '22222222-2222-4222-8222-222222222222' }, readAt: null, archivedAt: null, createdAt: '2026-01-01T10:00:00Z', ...over });

  it('liste, filtre les non lues, marque et archive', async () => {
    api.listNotifications.mockResolvedValue([n(), n({ id: 'n2', title: 'Déjà vue', readAt: '2026-01-01T11:00:00Z' }), n({ id: 'n3', title: 'Archivée', archivedAt: 'x' })]);
    api.markNotificationRead.mockResolvedValue({});
    api.markNotificationUnread.mockResolvedValue({});
    api.archiveNotification.mockResolvedValue({});
    await renderWithClient(<Notifications />);
    expect(await screen.findByText('Déjà vue')).toBeTruthy();
    expect(screen.queryByText('Archivée')).toBeNull();
    await fireEvent.press(screen.getByText('Non lues'));
    expect(screen.queryByText('Déjà vue')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Marquer comme lue'));
    await waitFor(() => expect(api.markNotificationRead).toHaveBeenCalledWith('n1'));
    await fireEvent.press(screen.getByLabelText('Archiver'));
    await waitFor(() => expect(api.archiveNotification).toHaveBeenCalledWith('n1'));
    await fireEvent.press(screen.getByText('Toutes'));
    await fireEvent.press(screen.getByLabelText('Marquer comme non lue'));
    await waitFor(() => expect(api.markNotificationUnread).toHaveBeenCalledWith('n2'));
    expect(isUnread(n())).toBe(true);
  });

  it('un appui ouvre l’écran concerné et marque comme lue', async () => {
    api.listNotifications.mockResolvedValue([n()]);
    api.markNotificationRead.mockResolvedValue({});
    await renderWithClient(<Notifications />);
    await fireEvent.press(await screen.findByLabelText(/Non lue : Paiement confirmé/));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/booking/[id]', params: { id: '22222222-2222-4222-8222-222222222222' } });
    await waitFor(() => expect(api.markNotificationRead).toHaveBeenCalledWith('n1'));
  });

  it('état vide', async () => {
    api.listNotifications.mockResolvedValue([]);
    await renderWithClient(<Notifications />);
    expect(await screen.findByText('Aucune notification')).toBeTruthy();
  });

  it('préférences : types, canaux, plage silencieuse validée puis enregistrée', async () => {
    api.getNotificationPreferences.mockResolvedValue({ disabledTypes: [], channels: { push: true, sms: true, email: false }, quietHours: { enabled: false, start: '22:00', end: '07:00' } });
    api.saveNotificationPreferences.mockResolvedValue({});
    await renderWithClient(<NotificationPreferencesScreen />);
    await fireEvent.press(await screen.findByLabelText('Évaluations'));
    await fireEvent.press(screen.getByLabelText('Ne pas me déranger la nuit'));
    await fireEvent.changeText(screen.getByLabelText('À (HH:MM)'), 'tard');
    expect(await screen.findByText(/Heures invalides/)).toBeTruthy();
    expect(screen.getByLabelText('Enregistrer').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('À (HH:MM)'), '06:30');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText('Préférences enregistrées.')).toBeTruthy();
    expect(api.saveNotificationPreferences.mock.calls[0][0]).toMatchObject({ disabledTypes: ['REVIEW'], quietHours: { enabled: true, end: '06:30' } });
    expect(quietHoursError({ enabled: false, start: 'x', end: 'y' })).toBeNull();
  });
});

describe('incidents', () => {
  it('refuse une description trop courte, envoie avec catégorie et gravité', async () => {
    useLocalSearchParams.mockReturnValue({ bookingId: '22222222-2222-4222-8222-222222222222', tripId: '11111111-1111-4111-8111-111111111111', category: 'PAYMENT' });
    api.createIncident.mockResolvedValue({ id: '33333333-3333-4333-8333-333333333333' });
    await renderWithClient(<NewIncident />);
    await fireEvent.press(screen.getByLabelText('Envoyer le signalement'));
    expect(await screen.findByText(/au moins 10 caractères/)).toBeTruthy();
    expect(api.createIncident).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Critique'));
    await fireEvent.changeText(screen.getByLabelText('Description'), 'Double débit constaté ce matin');
    await fireEvent.press(screen.getByLabelText('Envoyer le signalement'));
    await waitFor(() => expect(api.createIncident).toHaveBeenCalledWith({ category: 'PAYMENT', severity: 'CRITICAL', description: 'Double débit constaté ce matin', bookingId: '22222222-2222-4222-8222-222222222222', tripId: '11111111-1111-4111-8111-111111111111', attachments: undefined }));
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/incident/[id]', params: { id: '33333333-3333-4333-8333-333333333333' } });
  });

  it('ajoute une pièce jointe (envoi présigné)', async () => {
    useLocalSearchParams.mockReturnValue({});
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    api.incidentUploadUrl.mockResolvedValue({ key: 'incidents/u/1.jpg', url: 'https://s3.test', fields: {}, expiresInSeconds: 60 });
    api.uploadToPresigned.mockResolvedValue(undefined);
    api.createIncident.mockResolvedValue({ id: 'i2' });
    await renderWithClient(<NewIncident />);
    await fireEvent.press(screen.getByLabelText('Ajouter une photo'));
    expect(await screen.findByText('1 photo(s) ajoutée(s)')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Description'), 'Le véhicule était en mauvais état');
    await fireEvent.press(screen.getByLabelText('Envoyer le signalement'));
    await waitFor(() => expect(api.createIncident.mock.calls[0][0]).toMatchObject({ category: 'OTHER', attachments: ['incidents/u/1.jpg'] }));
    alert.mockRestore();
  });

  it('suivi : statut, échanges avec l’équipe, envoi d’un message', async () => {
    useLocalSearchParams.mockReturnValue({ id: '33333333-3333-4333-8333-333333333333' });
    api.getIncident.mockResolvedValue({ id: '33333333-3333-4333-8333-333333333333', category: 'PAYMENT', severity: 'MEDIUM', status: 'IN_REVIEW', description: 'Double débit', createdAt: '2026-01-01T10:00:00Z', messages: [{ id: 'm1', authorRole: 'TEAM', body: 'Nous vérifions', createdAt: '2026-01-01T11:00:00Z' }] });
    api.sendIncidentMessage.mockResolvedValue({});
    await renderWithClient(<IncidentDetail />);
    expect(await screen.findByText('En cours d’examen')).toBeTruthy();
    expect(screen.getByText('Nous vérifions')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Ton message'), 'Merci');
    await fireEvent.press(screen.getByLabelText('Envoyer'));
    await waitFor(() => expect(api.sendIncidentMessage).toHaveBeenCalledWith('33333333-3333-4333-8333-333333333333', 'Merci'));
  });

  it('un signalement résolu n’accepte plus de message', async () => {
    useLocalSearchParams.mockReturnValue({ id: '33333333-3333-4333-8333-333333333333' });
    api.getIncident.mockResolvedValue({ id: '33333333-3333-4333-8333-333333333333', category: 'OTHER', severity: 'LOW', status: 'RESOLVED', description: 'x', createdAt: '2026-01-01T10:00:00Z', resolution: 'Remboursé' });
    await renderWithClient(<IncidentDetail />);
    expect(await screen.findByText('Remboursé')).toBeTruthy();
    expect(screen.queryByLabelText('Ton message')).toBeNull();
  });
});

describe('transactions et reversements', () => {
  const items = [
    { type: 'PAYMENT', id: 'p1', paymentId: 'p1', at: '2026-01-01T10:00:00Z', amountXof: 2000, status: 'HELD', tripId: 't', route: 'A → B', priceXof: 2000, commissionXof: 200, driverNetXof: 1800 },
    { type: 'REFUND', id: 'r1', paymentId: 'p1', at: '2026-01-02T10:00:00Z', amountXof: 500, status: 'DONE', tripId: 't', route: 'A → B', reason: 'Annulation' },
  ];
  it('filtre, ouvre un reçu et exporte en CSV par partage', async () => {
    api.transactionsHistory.mockResolvedValue({ total: 2, take: 50, skip: 0, items });
    api.exportTransactionsCsv.mockResolvedValue('date;type\n2026;PAYMENT');
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderWithClient(<Transactions />);
    expect(await screen.findByText('2 transactions')).toBeTruthy();
    expect(screen.getByText(/Motif : Annulation/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Voir le reçu'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/receipt/[paymentId]', params: { paymentId: 'p1' } });
    await fireEvent.press(screen.getByText('Remboursements'));
    await waitFor(() => expect(api.transactionsHistory.mock.calls.at(-1)?.[0]).toMatchObject({ type: 'REFUND' }));
    await fireEvent.press(screen.getByLabelText('Exporter en CSV'));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: 'transactions.csv', message: 'date;type\n2026;PAYMENT' }));
    expect(periodStart('ALL')).toBeUndefined();
    expect(periodStart('30', new Date('2026-02-01T00:00:00Z'))?.toISOString()).toBe('2026-01-02T00:00:00.000Z');
  });

  it('erreur d’export et état vide', async () => {
    api.transactionsHistory.mockResolvedValue({ total: 0, take: 50, skip: 0, items: [] });
    api.exportTransactionsCsv.mockRejectedValue(new Error('Export impossible'));
    await renderWithClient(<Transactions />);
    expect(await screen.findByText('Aucune transaction')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Exporter en CSV'));
    expect(await screen.findByText('Export impossible')).toBeTruthy();
  });

  it('reversements du conducteur', async () => {
    api.myPayouts.mockResolvedValue({
      upcomingXof: 1800, frozenXof: 0, paidXof: 900, take: 50, skip: 0,
      items: [{ id: 'o1', paymentId: 'p', amountXof: 1800, status: 'PENDING', scheduledFor: '2026-01-05T00:00:00Z', paidAt: null, priceXof: 2000, commissionXof: 200, trip: 'A → B', tripId: 't' }],
    });
    await renderWithClient(<Payouts />);
    expect(await screen.findByText('Reversement')).toBeTruthy();
    expect(screen.getByText(/Prévu le/)).toBeTruthy();
  });
});

describe('identité', () => {
  it('invite à déposer une pièce puis envoie le dossier', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    api.identityStatus.mockResolvedValue({ status: 'NONE', verified: false, verifiedAt: null, rejectionReason: null, submittedAt: null });
    api.identityUploadUrl.mockResolvedValue({ key: 'identity/me/1.jpg', url: 'https://s3.test', fields: {}, expiresInSeconds: 60 });
    api.uploadToPresigned.mockResolvedValue(undefined);
    api.submitIdentity.mockResolvedValue({ id: 'v', status: 'PENDING' });
    await renderWithClient(<Identity />);
    expect(await screen.findByText('Non vérifiée')).toBeTruthy();
    await fireEvent.press(screen.getByText('Passeport'));
    await fireEvent.press(screen.getByLabelText('Ajouter la photo de la pièce'));
    await waitFor(() => expect(api.submitIdentity).toHaveBeenCalledWith({ documentType: 'PASSPORT', storageKey: 'identity/me/1.jpg' }));
    alert.mockRestore();
  });

  it('affiche les états vérifié, en cours et refusé', async () => {
    api.identityStatus.mockResolvedValue({ status: 'VERIFIED', verified: true, verifiedAt: '2026-01-01T00:00:00Z', rejectionReason: null, submittedAt: null });
    await renderWithClient(<Identity />);
    expect(await screen.findByText('Identité vérifiée')).toBeTruthy();
    expect(screen.queryByText('Déposer une pièce')).toBeNull();
  });

  it('affiche l’état refusé', async () => {
    api.identityStatus.mockResolvedValue({ status: 'REJECTED', verified: false, verifiedAt: null, rejectionReason: 'Photo floue', submittedAt: null });
    await renderWithClient(<Identity />);
    expect(await screen.findByText(/Photo floue/)).toBeTruthy();
    expect(screen.getByText('Déposer une pièce')).toBeTruthy();
    expect(isOwnerView({ verified: true })).toBe(false);
  });
});

describe('véhicules', () => {
  const detail = (over: Record<string, unknown> = {}) => ({ id: '44444444-4444-4444-8444-444444444444', plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Gris', seats: 3, verification: 'PENDING', verified: false, photos: [{ id: 'p1', position: 0, url: 'https://x/1.jpg' }], ...over });

  it('liste avec statut de vérification', async () => {
    api.listMyVehicles.mockResolvedValue([{ id: '44444444-4444-4444-8444-444444444444', plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Gris', seats: 3, verification: 'VERIFIED' }]);
    await renderWithClient(<Vehicles />);
    expect(await screen.findByText('Véhicule vérifié')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Véhicule Toyota Yaris'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/driver/vehicle/[id]', params: { id: '44444444-4444-4444-8444-444444444444' } });
  });

  it('liste vide', async () => {
    api.listMyVehicles.mockResolvedValue([]);
    await renderWithClient(<Vehicles />);
    expect(await screen.findByText('Aucun véhicule')).toBeTruthy();
  });

  it('plaque modifiable avant vérification ; ajout et retrait de photos', async () => {
    useLocalSearchParams.mockReturnValue({ id: '44444444-4444-4444-8444-444444444444' });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => buttons?.[1]?.onPress?.());
    api.getVehicle.mockResolvedValue(detail());
    api.vehicleVerification.mockResolvedValue({ photoCount: 1 });
    api.updateVehicle.mockResolvedValue({});
    api.vehiclePhotoUploadUrl.mockResolvedValue({ key: 'vehicles/u/v1/1.jpg', url: 'https://s3.test', fields: {}, expiresInSeconds: 60 });
    api.uploadToPresigned.mockResolvedValue(undefined);
    api.addVehiclePhotos.mockResolvedValue({});
    api.removeVehiclePhoto.mockResolvedValue(undefined);
    await renderWithClient(<VehicleScreen />);
    expect(await screen.findByText('Photos (1/5)')).toBeTruthy();
    expect(screen.getByLabelText('Plaque d’immatriculation').props.editable).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Couleur'), 'Noir');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(api.updateVehicle).toHaveBeenCalledWith('44444444-4444-4444-8444-444444444444', expect.objectContaining({ color: 'Noir', plate: 'AB 1234' })));
    await fireEvent.press(screen.getByLabelText('Ajouter une photo'));
    await waitFor(() => expect(api.addVehiclePhotos).toHaveBeenCalledWith('44444444-4444-4444-8444-444444444444', ['vehicles/u/v1/1.jpg']));
    await fireEvent.press(screen.getByLabelText('Retirer la photo 1'));
    await waitFor(() => expect(api.removeVehiclePhoto).toHaveBeenCalledWith('44444444-4444-4444-8444-444444444444', 'p1'));
    alert.mockRestore();
  });

  it('plaque figée une fois le véhicule vérifié, avertissement si l’identité change', async () => {
    useLocalSearchParams.mockReturnValue({ id: '44444444-4444-4444-8444-444444444444' });
    api.getVehicle.mockResolvedValue(detail({ verification: 'VERIFIED', verified: true }));
    api.vehicleVerification.mockResolvedValue({ photoCount: 1 });
    api.updateVehicle.mockResolvedValue({});
    await renderWithClient(<VehicleScreen />);
    await screen.findByText('Photos (1/5)');
    expect(screen.getByLabelText('Plaque d’immatriculation').props.editable).toBe(false);
    await fireEvent.changeText(screen.getByLabelText('Marque'), 'Honda');
    expect(screen.getByText(/remet le véhicule en attente de vérification/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    await waitFor(() => expect(api.updateVehicle).toHaveBeenCalled());
    expect(api.updateVehicle.mock.calls[0][1]).not.toHaveProperty('plate');
  });

  it('refuse une saisie invalide', async () => {
    useLocalSearchParams.mockReturnValue({ id: '44444444-4444-4444-8444-444444444444' });
    api.getVehicle.mockResolvedValue(detail());
    api.vehicleVerification.mockResolvedValue({ photoCount: 0 });
    await renderWithClient(<VehicleScreen />);
    expect(await screen.findByText(/au moins une photo/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Marque'), ' ');
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText(/obligatoires/)).toBeTruthy();
    expect(api.updateVehicle).not.toHaveBeenCalled();
  });
});

describe('évaluations', () => {
  it('liste, critères et contestation d’une évaluation reçue', async () => {
    useLocalSearchParams.mockReturnValue({ userId: '66666666-6666-4666-8666-666666666666' });
    api.ratingSummary.mockResolvedValue({ average: 4.5, count: 2, distribution: {}, criteria: { punctuality: 4.5, respect: null }, recentComments: [] });
    api.userRatings.mockResolvedValue({ total: 1, take: 20, skip: 0, items: [{ id: 'r1', rating: 2, comment: 'Retard', createdAt: '2026-01-01T00:00:00Z', authorFirstName: 'Koffi', fromRole: 'PASSENGER' }] });
    api.disputeRating.mockResolvedValue({ disputed: true });
    await renderWithClient(<Ratings />);
    expect(await screen.findByText('« Retard »')).toBeTruthy();
    expect(screen.getByText('Ponctualité')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Contester cette évaluation'));
    expect(screen.getByLabelText('Envoyer la contestation').props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText('Pourquoi contestes-tu cette évaluation ?'), 'Je n’étais pas présent');
    await fireEvent.press(screen.getByLabelText('Envoyer la contestation'));
    expect(await screen.findByText(/transmise à l’équipe/)).toBeTruthy();
    expect(api.disputeRating).toHaveBeenCalledWith('r1', 'Je n’étais pas présent');
  });

  it('on ne conteste pas l’évaluation d’un autre membre', async () => {
    useLocalSearchParams.mockReturnValue({ userId: '77777777-7777-4777-8777-777777777777' });
    api.ratingSummary.mockResolvedValue({ average: null, count: 0, distribution: {}, criteria: {}, recentComments: [] });
    api.userRatings.mockResolvedValue({ total: 1, take: 20, skip: 0, items: [{ id: 'r1', rating: 5, comment: null, createdAt: '2026-01-01T00:00:00Z', authorFirstName: null, fromRole: 'DRIVER' }] });
    await renderWithClient(<Ratings />);
    expect(await screen.findByText(/Aucun commentaire publié/)).toBeTruthy();
    expect(screen.queryByLabelText('Contester cette évaluation')).toBeNull();
  });

  it('évaluation d’un trajet : les 5 critères + conduite pour un passager', async () => {
    useLocalSearchParams.mockReturnValue({ bookingId: '22222222-2222-4222-8222-222222222222' });
    api.reservationDetail.mockResolvedValue(reservation({ driver: { id: 'd1', firstName: 'Awa' } }));
    api.rateBooking.mockResolvedValue({});
    await renderWithClient(<Review />);
    for (const label of ['Ponctualité', 'Comportement', 'Respect des engagements', 'Communication', 'Qualité du trajet', 'Conduite']) expect(await screen.findByText(label)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Envoyer mon avis'));
    expect(await screen.findByText('Choisis une note globale.')).toBeTruthy();
    await fireEvent.press(screen.getAllByText('5 ★')[0]);
    await fireEvent.press(screen.getAllByText('4 ★')[1]);
    await fireEvent.press(screen.getByLabelText('Envoyer mon avis'));
    expect(await screen.findByText('Merci !')).toBeTruthy();
    expect(api.rateBooking.mock.calls[0]).toEqual(['22222222-2222-4222-8222-222222222222', { rating: 5, punctuality: 4, comment: undefined }]);
  });

  it('un conducteur n’évalue pas la conduite', () => {
    expect(criteriaFor(true).map((c) => c.key)).not.toContain('driving');
    expect(criteriaFor(false)).toHaveLength(6);
  });
});

describe('interface commune', () => {
  it('onglet actif : fond accent-soft, trait de 2 px, 48 dp minimum, état annoncé', async () => {
    const press = jest.fn();
    await renderWithClient(<TabBarButton accessibilityState={{ selected: true }} accessibilityLabel="Accueil" onPress={press}><></></TabBarButton>);
    const tab = screen.getByLabelText('Accueil');
    expect(tab.props.accessibilityState.selected).toBe(true);
    const style = Array.isArray(tab.props.style) ? Object.assign({}, ...tab.props.style) : tab.props.style;
    expect(style.backgroundColor).toBe(lightTheme.accentSoft);
    expect(style.minHeight).toBe(MIN_TOUCH);
    await fireEvent.press(tab);
    expect(press).toHaveBeenCalled();
  });

  it('onglet inactif : fond transparent', async () => {
    await renderWithClient(<TabBarButton accessibilityState={{ selected: false }} accessibilityLabel="Profil"><></></TabBarButton>);
    const style = screen.getByLabelText('Profil').props.style;
    expect((Array.isArray(style) ? Object.assign({}, ...style) : style).backgroundColor).toBe('transparent');
  });

  it('un texte juridique qui parle encore de plafond est signalé « à actualiser »', async () => {
    useLocalSearchParams.mockReturnValue({ document: 'TERMS' });
    api.getLegalTexts.mockResolvedValue([{ document: 'TERMS', title: 'CGU', version: '1', validated: false, paragraphs: ['La participation ne peut excéder le montant maximal affiché.'] }]);
    await renderWithClient(<LegalScreen />);
    expect(await screen.findByText(/À actualiser/)).toBeTruthy();
    expect(quote().paymentRequired).toBe(true);
  });
});
