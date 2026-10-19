import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Share } from 'react-native';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('expo-location', () => ({ requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), Accuracy: { Balanced: 3 } }));
jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null, DateTimePickerAndroid: { open: jest.fn() } }));
jest.mock('../src/api', () => require('../test-utils/setup').createApiMock());
jest.mock('../src/auth/store', () => ({ useAuth: (select?: (s: unknown) => unknown) => { const s = { user: { id: '66666666-6666-4666-8666-666666666666', phone: '+2290197000000' } }; return select ? select(s) : s; } }));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import Bookings from '../app/(tabs)/bookings';
import BookingDetail, { adjustmentMessage } from '../app/booking/[id]';
import CancelBooking, { hoursLabel } from '../app/cancel/[bookingId]';
import Payment from '../app/payment/[bookingId]';
import ReceiptScreen, { receiptText } from '../app/receipt/[paymentId]';
import Results from '../app/results';
import TripDetail from '../app/trip/[id]';
import { future, quote, renderWithClient, reservation } from '../test-utils/setup';
import { IDEMPOTENCY_PATTERN } from '../src/lib/payment';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { router, useLocalSearchParams } = routerModule as unknown as { router: { push: jest.Mock; replace: jest.Mock }; useLocalSearchParams: jest.Mock };
const NBSP = ' ';

const outcome = (over: Record<string, unknown> = {}) => ({
  paymentId: '55555555-5555-4555-8555-555555555555', bookingId: '22222222-2222-4222-8222-222222222222', status: 'HELD', bookingStatus: 'PENDING', amounts: { subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000, driverNetXof: 1800 },
  method: 'MTN_MOMO', payerPhoneMasked: '+229 •• •• 00 00', failureReason: null, ...over,
});

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
  for (const m of [router.push, router.replace]) m.mockClear();
});

describe('paiement Mobile Money', () => {
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ bookingId: '22222222-2222-4222-8222-222222222222' });
    api.reservationDetail.mockResolvedValue(reservation({ status: 'AWAITING_PAYMENT', expiresAt: future(14) }));
    api.getQuote.mockResolvedValue(quote());
  });

  it('affiche le montant, le compte à rebours et le bandeau de démonstration', async () => {
    await renderWithClient(<Payment />);
    expect(await screen.findByText(`Payer 2 000${NBSP}FCFA`)).toBeTruthy();
    expect(screen.getByText(/Tu as encore 1[34]:/)).toBeTruthy();
    expect(screen.getByText(/Mode démonstration/)).toBeTruthy();
    expect(screen.getByLabelText('Numéro Mobile Money à débiter').props.value).toBe('+2290197000000');
  });

  it('paiement en attente de validation : message clair, interrogation du statut, puis confirmation sans second débit', async () => {
    api.processPayment.mockResolvedValue(outcome({ status: 'PENDING', bookingStatus: 'AWAITING_PAYMENT' }));
    api.getPayment
      .mockResolvedValueOnce({ id: 'pay1', status: 'PENDING', failureReason: null })
      .mockResolvedValue({ id: 'pay1', status: 'HELD', failureReason: null });
    await renderWithClient(<Payment />);
    await fireEvent.press(await screen.findByLabelText(/^Payer/));
    expect(await screen.findByText('Validation en attente')).toBeTruthy();
    expect(screen.getByText(/Valide le paiement sur ton téléphone/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Payer/)).toBeNull();
    expect(await screen.findByText('Paiement confirmé', undefined, { timeout: 8000 })).toBeTruthy();
    expect(api.processPayment).toHaveBeenCalledTimes(1);
    expect(api.getPayment).toHaveBeenCalledWith('pay1');
  });

  it('paiement en attente puis refusé par le client : rien n’est débité, nouvelle tentative proposée', async () => {
    api.processPayment.mockResolvedValue(outcome({ status: 'PENDING', bookingStatus: 'AWAITING_PAYMENT' }));
    api.getPayment.mockResolvedValue({ id: 'pay1', status: 'FAILED', failureReason: 'Refusé par le client' });
    await renderWithClient(<Payment />);
    await fireEvent.press(await screen.findByLabelText(/^Payer/));
    expect(await screen.findByText(/Refusé par le client/, undefined, { timeout: 8000 })).toBeTruthy();
    expect(await screen.findByText('Réessayer')).toBeTruthy();
  });

  it('refuse un numéro invalide sans appeler le serveur', async () => {
    await renderWithClient(<Payment />);
    await screen.findByLabelText('Moyen de paiement');
    await fireEvent.changeText(screen.getByLabelText('Numéro Mobile Money à débiter'), 'abc');
    await fireEvent.press(screen.getByLabelText(/^Payer/));
    expect(await screen.findByText(/Numéro Mobile Money invalide/)).toBeTruthy();
    expect(api.processPayment).not.toHaveBeenCalled();
  });

  it('une coupure réseau relance avec la MÊME clé ; un échec confirmé ouvre une NOUVELLE clé', async () => {
    api.processPayment
      .mockRejectedValueOnce(new Error('réseau'))
      .mockResolvedValueOnce(outcome({ status: 'FAILED', bookingStatus: 'AWAITING_PAYMENT', failureReason: 'Solde insuffisant' }))
      .mockResolvedValueOnce(outcome());
    await renderWithClient(<Payment />);
    await screen.findByLabelText('Moyen de paiement');
    await fireEvent.press(screen.getByText('Orange Money'));

    await fireEvent.press(screen.getByLabelText(/^Payer/));
    expect(await screen.findByText(/connexion a été coupée/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Relancer'));
    expect(await screen.findByText(/Solde insuffisant/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Paiement confirmé')).toBeTruthy();

    const keys = api.processPayment.mock.calls.map((c) => c[0] as string);
    expect(keys).toHaveLength(3);
    expect(keys[0]).toBe(keys[1]); // relance après coupure : même clé
    expect(keys[2]).not.toBe(keys[1]); // après un échec confirmé : nouvelle clé
    for (const k of keys) expect(k).toMatch(IDEMPOTENCY_PATTERN);
    expect(api.processPayment.mock.calls[0][1]).toEqual({ bookingId: '22222222-2222-4222-8222-222222222222', method: 'ORANGE_MONEY', phone: '+2290197000000' });
  });

  it('confirme le paiement et mène au reçu', async () => {
    api.processPayment.mockResolvedValue(outcome());
    await renderWithClient(<Payment />);
    await screen.findByLabelText('Moyen de paiement');
    await fireEvent.press(screen.getByLabelText(/^Payer/));
    expect(await screen.findByText('Paiement confirmé')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Voir le reçu'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/receipt/[paymentId]', params: { paymentId: '55555555-5555-4555-8555-555555555555' } });
  });

  it('un délai dépassé bloque le paiement', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ status: 'AWAITING_PAYMENT', expiresAt: new Date(Date.now() - 1000).toISOString() }));
    await renderWithClient(<Payment />);
    expect(await screen.findByText(/délai de paiement est dépassé/)).toBeTruthy();
    expect(screen.getByLabelText(/^Payer/).props.accessibilityState.disabled).toBe(true);
  });

  it('une réservation déjà payée n’attend plus de paiement', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ status: 'PENDING' }));
    await renderWithClient(<Payment />);
    expect(await screen.findByText(/n’attend plus de paiement/)).toBeTruthy();
  });

  it('un paiement remboursé est expliqué', async () => {
    api.processPayment.mockResolvedValue(outcome({ status: 'REFUNDED', bookingStatus: 'EXPIRED', failureReason: 'La réservation n’était plus ouverte' }));
    await renderWithClient(<Payment />);
    await screen.findByLabelText('Moyen de paiement');
    await fireEvent.press(screen.getByLabelText(/^Payer/));
    expect(await screen.findByText('Paiement remboursé')).toBeTruthy();
  });
});

describe('reçu', () => {
  it('affiche le détail et prépare un texte partageable', async () => {
    useLocalSearchParams.mockReturnValue({ paymentId: '55555555-5555-4555-8555-555555555555' });
    const receipt = {
      receiptNumber: 'REC-202601-ABCD1234', issuedAt: '2026-01-01T10:00:00Z', paymentId: '55555555-5555-4555-8555-555555555555', status: 'HELD', trip: { id: '11111111-1111-4111-8111-111111111111', from: 'Cotonou', to: 'Porto-Novo', departureAt: '2026-01-02T10:00:00Z', seats: 2, pricePerSeatXof: 1000 },
      passenger: 'Koffi', driver: 'Awa', method: 'MTN_MOMO', payerPhoneMasked: '•• 00', amounts: { subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000, driverNetXof: 1800, refundedXof: 500 },
      refunds: [{ id: 'r1', amountXof: 500, processedAt: '2026-01-03T10:00:00Z', reason: 'x' }], payout: null,
    };
    api.getReceipt.mockResolvedValue(receipt);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderWithClient(<ReceiptScreen />);
    expect(await screen.findByText('REC-202601-ABCD1234 · mar. 1 janv. · 11:00'.replace('mar.', 'jeu.'))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Partager le reçu'));
    expect(share).toHaveBeenCalledWith({ message: receiptText(receipt as never) });
    expect(receiptText(receipt as never)).toContain('Remboursé');
  });
});

describe('annulation par le passager', () => {
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ bookingId: '22222222-2222-4222-8222-222222222222' });
    api.getCancellationPolicy.mockResolvedValue(quote().cancellationPolicy);
    api.getQuote.mockResolvedValue(quote());
  });

  it('montre la pénalité et le remboursement AVANT la confirmation', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ trip: { ...reservation().trip, departureAt: future(60) } }));
    await renderWithClient(<CancelBooking />);
    expect((await screen.findAllByText(`1 000${NBSP}FCFA`)).length).toBeGreaterThan(0); // remboursement : 50 % de 2 000
    expect(screen.getByText(/Pénalité \(50 %\)/)).toBeTruthy();
    expect(api.cancelReservation).not.toHaveBeenCalled();
    expect(screen.getByText(/Barème d’annulation/)).toBeTruthy();
  });

  it('confirme l’annulation et affiche le remboursement renvoyé par le serveur', async () => {
    api.reservationDetail.mockResolvedValue(reservation());
    api.cancelReservation.mockResolvedValue({ cancelled: true, refund: { refundXof: 1800, penaltyXof: 200 } });
    await renderWithClient(<CancelBooking />);
    await screen.findByText('Annuler la réservation ?');
    await fireEvent.press(screen.getByLabelText('Confirmer l’annulation'));
    expect(await screen.findByText('Réservation annulée')).toBeTruthy();
    expect(screen.getByText(/pénalité retenue/)).toBeTruthy();
    expect(api.cancelReservation).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222');
  });

  it('une réservation en attente de paiement s’annule gratuitement', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ status: 'AWAITING_PAYMENT' }));
    await renderWithClient(<CancelBooking />);
    expect(await screen.findByText(/annulation est gratuite/)).toBeTruthy();
  });

  it('affiche l’erreur du serveur', async () => {
    api.reservationDetail.mockResolvedValue(reservation());
    api.cancelReservation.mockRejectedValue(new Error('Le trajet a déjà commencé'));
    await renderWithClient(<CancelBooking />);
    await screen.findByText('Annuler la réservation ?');
    await fireEvent.press(screen.getByLabelText('Confirmer l’annulation'));
    expect(await screen.findByText('Le trajet a déjà commencé')).toBeTruthy();
  });

  it('formate le temps restant', () => {
    expect(hoursLabel(3.34)).toBe('3 h 20');
    expect(hoursLabel(0.75)).toBe('45 min');
    expect(hoursLabel(-1)).toContain('imminent');
  });
});

describe('détail d’une réservation', () => {
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ id: '22222222-2222-4222-8222-222222222222' });
    api.getTrip.mockResolvedValue({ id: '11111111-1111-4111-8111-111111111111', driverId: 'd1', status: 'SCHEDULED', vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Gris', plate: 'AB 123' } });
  });

  it('une réservation à payer propose le paiement avec compte à rebours', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ status: 'AWAITING_PAYMENT', expiresAt: future(10) }));
    await renderWithClient(<BookingDetail />);
    expect(await screen.findByText(/En attente de ton paiement : il reste/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Payer maintenant'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/payment/[bookingId]', params: { bookingId: '22222222-2222-4222-8222-222222222222' } });
  });

  it('modifie le nombre de places et explique l’ajustement du paiement', async () => {
    api.reservationDetail.mockResolvedValue(reservation());
    api.changeSeats.mockResolvedValue({ booking: {}, changed: true, paymentAdjustment: { code: 'PAYMENT_ADJUSTMENT_REQUIRED', deltaXof: 1000, handled: true } });
    await renderWithClient(<BookingDetail />);
    await screen.findByText('Modifier le nombre de places');
    await fireEvent.press(screen.getAllByText('3')[0]);
    await fireEvent.press(screen.getByLabelText('Enregistrer'));
    expect(await screen.findByText(/complément de 1.000/)).toBeTruthy();
    expect(api.changeSeats).toHaveBeenCalledWith('22222222-2222-4222-8222-222222222222', 3);
  });

  it('un trajet annulé par le conducteur mène aux alternatives', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ status: 'CANCELLED', trip: { ...reservation().trip, status: 'CANCELLED' } }));
    await renderWithClient(<BookingDetail />);
    await fireEvent.press(await screen.findByLabelText('Voir les trajets de remplacement'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/replacement/[bookingId]', params: { bookingId: '22222222-2222-4222-8222-222222222222' } });
  });

  it('propose l’annulation, l’incident et l’évaluation selon l’état', async () => {
    api.reservationDetail.mockResolvedValue(reservation({ completedAt: '2026-01-02T00:00:00Z' }));
    await renderWithClient(<BookingDetail />);
    await fireEvent.press(await screen.findByLabelText('Annuler la réservation'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/cancel/[bookingId]', params: { bookingId: '22222222-2222-4222-8222-222222222222' } });
    await fireEvent.press(screen.getByLabelText('Signaler un incident'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/incident/new', params: { bookingId: '22222222-2222-4222-8222-222222222222', tripId: '11111111-1111-4111-8111-111111111111' } });
    expect(screen.getByLabelText('Évaluer ce trajet')).toBeTruthy();
  });

  it('messages d’ajustement', () => {
    expect(adjustmentMessage(null)).toBe('Nombre de places modifié.');
    expect(adjustmentMessage({ deltaXof: -500, handled: false })).toContain('remboursés');
    expect(adjustmentMessage({ deltaXof: -500, handled: false })).toContain('équipe');
  });
});

describe('mes réservations', () => {
  const list = [
    reservation({ id: 'a', status: 'AWAITING_PAYMENT', expiresAt: future(12) }),
    reservation({ id: 'b', phase: 'PAST', completedAt: '2026-01-01T00:00:00Z', trip: { ...reservation().trip, originLabel: 'Ouidah' } }),
    reservation({ id: 'c', status: 'CANCELLED', trip: { ...reservation().trip, originLabel: 'Parakou' } }),
  ];
  beforeEach(() => {
    api.reservationHistory.mockResolvedValue({ total: 3, take: 50, skip: 0, items: list });
    api.transactionsHistory.mockResolvedValue({ total: 1, take: 100, skip: 0, items: [{ type: 'PAYMENT', status: 'HELD', tripId: '11111111-1111-4111-8111-111111111111', amountXof: 2000 }] });
  });

  it('classe par onglet, montre le compte à rebours et les montants payés', async () => {
    await renderWithClient(<Bookings />);
    expect(await screen.findByText('En attente de paiement')).toBeTruthy();
    expect(screen.getByText(/Paiement à faire dans/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/payé : 2.000/)).toBeTruthy());
    await fireEvent.press(screen.getByText('Terminées'));
    expect(await screen.findByText(/Ouidah/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Annulées'));
    expect(await screen.findByText(/Parakou/)).toBeTruthy();
    expect(screen.queryByText(/Ouidah/)).toBeNull();
  });

  it('état vide avec action', async () => {
    api.reservationHistory.mockResolvedValue({ total: 0, take: 50, skip: 0, items: [] });
    await renderWithClient(<Bookings />);
    expect(await screen.findByText('Aucune réservation')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Chercher un trajet'));
    expect(router.push).toHaveBeenCalledWith('/search');
  });

  it('erreur réseau avec « Réessayer »', async () => {
    api.reservationHistory.mockRejectedValueOnce(new Error('Pas de connexion')).mockResolvedValue({ total: 0, take: 50, skip: 0, items: [] });
    await renderWithClient(<Bookings />);
    expect(await screen.findByText('Pas de connexion')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Réessayer'));
    expect(await screen.findByText('Aucune réservation')).toBeTruthy();
  });
});

describe('résultats de recherche', () => {
  const result = (over: Record<string, unknown> = {}) => ({
    tripId: '11111111-1111-4111-8111-111111111111', score: 90, factors: [{ code: 'time', value: 1, label: 'Heure proche' }], detourMin: 3, departureAt: future(120), originLabel: 'Cotonou', destinationLabel: 'Porto-Novo',
    origin: { lat: 1, lng: 1 }, destination: { lat: 2, lng: 2 }, seatsAvailable: 3, fareXof: 1000, farePerPassengerXof: 1000, totalFareXof: 2000, seatsRequested: 2,
    driver: { id: 'd1', firstName: 'Awa', verified: true, identityVerified: true, rating: 4.6, ratingCount: 12 },
    vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Gris', verified: true, photos: ['https://photos.test/1.jpg'] }, ...over,
  });
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ oLabel: 'Cotonou', oLat: '6.37', oLng: '2.39', dLabel: 'Porto-Novo', dLat: '6.49', dLng: '2.63', at: new Date(Date.now() + 3_600_000).toISOString(), seats: '2' });
    api.searchTripsV2.mockResolvedValue({ results: [result()], canCreateAlert: false });
    api.getAvailableSeats.mockResolvedValue({ tripId: '11111111-1111-4111-8111-111111111111', status: 'SCHEDULED', seatsTotal: 4, seatsAvailable: 1, full: false, bookable: true, asOf: '' });
  });

  it('affiche prix total, note, badges, véhicule et places restantes en direct', async () => {
    await renderWithClient(<Results />);
    expect(await screen.findByText(`2 000${NBSP}FCFA`)).toBeTruthy();
    expect(screen.getByText('total pour 2 places')).toBeTruthy();
    expect(screen.getByText('Conducteur vérifié')).toBeTruthy();
    expect(screen.getByText('Identité vérifiée')).toBeTruthy();
    expect(screen.getByText('Véhicule vérifié')).toBeTruthy();
    expect(screen.getByLabelText('Photo du véhicule Toyota')).toBeTruthy();
    expect(await screen.findByText('1 place restante')).toBeTruthy(); // valeur en direct, pas celle du résultat
  });

  it('applique les filtres et le tri via l’API', async () => {
    await renderWithClient(<Results />);
    await screen.findByText('Conducteur vérifié');
    await fireEvent.press(screen.getByLabelText('Filtres'));
    await fireEvent.changeText(screen.getByLabelText('Prix maximal (FCFA)'), '1500');
    await fireEvent.press(screen.getByText('4 ★ et +'));
    await fireEvent.press(screen.getByLabelText('Identité vérifiée seulement'));
    await fireEvent.press(screen.getByLabelText('Appliquer les filtres'));
    await waitFor(() => expect(api.searchTripsV2).toHaveBeenCalledTimes(2));
    expect(api.searchTripsV2.mock.calls[1][0]).toMatchObject({ maxFareXof: 1500, minRating: 4, verifiedOnly: true, seats: 2 });
    await fireEvent.press(screen.getByText('Prix'));
    await waitFor(() => expect(api.searchTripsV2.mock.calls.at(-1)?.[0]).toMatchObject({ sort: 'price' }));
  });

  it('refuse un filtre invalide', async () => {
    await renderWithClient(<Results />);
    await screen.findByText('Conducteur vérifié');
    await fireEvent.press(screen.getByLabelText('Filtres'));
    await fireEvent.changeText(screen.getByLabelText('Arriver avant (HH:MM)'), '99');
    await fireEvent.press(screen.getByLabelText('Appliquer les filtres'));
    expect(await screen.findByText(/Heure d’arrivée invalide/)).toBeTruthy();
    expect(api.searchTripsV2).toHaveBeenCalledTimes(1);
  });

  it('sauvegarde la recherche', async () => {
    api.saveSearch.mockResolvedValue({ id: 's1' });
    await renderWithClient(<Results />);
    await screen.findByText('Conducteur vérifié');
    await fireEvent.press(screen.getByLabelText('Sauvegarder cette recherche'));
    expect(await screen.findByText(/Recherche sauvegardée/)).toBeTruthy();
    expect(api.saveSearch.mock.calls[0][0]).toMatchObject({ originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', seats: 2, alerts: true });
  });

  it('aucun résultat : élargir ou créer une alerte', async () => {
    api.searchTripsV2.mockResolvedValue({ results: [], canCreateAlert: true });
    api.createAlert.mockResolvedValue({});
    await renderWithClient(<Results />);
    expect(await screen.findByText('Aucun trajet pour le moment')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Prévenez-moi si un trajet apparaît'));
    expect(await screen.findByText(/C’est noté/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Élargir l’horaire (± 4 h)'));
    await waitFor(() => expect(api.searchTripsV2.mock.calls.at(-1)?.[0]).toMatchObject({ windowMin: 240 }));
  });

  it('explique la compatibilité et ouvre le détail', async () => {
    await renderWithClient(<Results />);
    await fireEvent.press(await screen.findByText('Pourquoi ce trajet ?'));
    expect(screen.getByText('• Heure proche')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/^Trajet à/));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/trip/[id]', params: { id: '11111111-1111-4111-8111-111111111111', seats: '2' } });
  });
});

describe('détail du trajet', () => {
  const trip = {
    id: '11111111-1111-4111-8111-111111111111', driverId: 'd1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: future(180), seatsTotal: 4, seatsAvailable: 3, status: 'SCHEDULED', fareXof: 1000, notes: null,
    preferences: { smoking: false, music: 'LOW' }, waypoints: [{ seq: 0, label: 'Calavi', isMeetingPoint: false }],
    vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Gris', verified: true, photos: ['https://photos.test/1.jpg', 'https://photos.test/2.jpg'] },
    driver: { id: 'd1', firstName: 'Awa', verified: true, identityVerified: true, rating: 4.5, ratingCount: 8 },
  };
  beforeEach(() => {
    useLocalSearchParams.mockReturnValue({ id: '11111111-1111-4111-8111-111111111111', seats: '2' });
    api.getTrip.mockResolvedValue(trip);
    api.getQuote.mockResolvedValue(quote());
    api.getReputation.mockResolvedValue({ rating: 4.5, ratingCount: 8, completedTripsAsDriver: 20, comments: [{ rating: 5, comment: 'Très ponctuelle', createdAt: '' }] });
    api.getAvailableSeats.mockResolvedValue({ tripId: '11111111-1111-4111-8111-111111111111', status: 'SCHEDULED', seatsTotal: 4, seatsAvailable: 3, full: false, bookable: true, asOf: '' });
  });

  it('montre prix, commission, total, véhicule, conducteur, avis, préférences et politique d’annulation', async () => {
    await renderWithClient(<TripDetail />);
    expect(await screen.findByText('Total à payer')).toBeTruthy();
    expect(screen.getAllByText(`2 000${NBSP}FCFA`).length).toBeGreaterThan(0);
    expect(screen.getByText(/La commission de la plateforme est prélevée sur la part du conducteur/)).toBeTruthy();
    expect(screen.getByText('Véhicule vérifié')).toBeTruthy();
    expect(screen.getByLabelText('Photos du véhicule, photo 2 sur 2')).toBeTruthy();
    expect(screen.getByText(/La plaque s’affiche après acceptation/)).toBeTruthy();
    expect(screen.getByText('Identité vérifiée')).toBeTruthy();
    expect(screen.getByText('« Très ponctuelle »')).toBeTruthy();
    expect(screen.getByText('Non-fumeur')).toBeTruthy();
    expect(screen.getByText('Étapes : Calavi')).toBeTruthy();
    expect(screen.getByText(/24 h ou plus avant le départ : annulation gratuite/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Voir les avis'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/ratings/[userId]', params: { userId: 'd1' } });
  });

  it('un trajet payant mène au paiement après la réservation', async () => {
    api.createReservation.mockResolvedValue({ id: 'b9', status: 'AWAITING_PAYMENT' });
    await renderWithClient(<TripDetail />);
    await fireEvent.press(await screen.findByLabelText('Continuer vers le paiement'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/payment/[bookingId]', params: { bookingId: 'b9' } }));
    expect(api.createReservation).toHaveBeenCalledWith({ tripId: '11111111-1111-4111-8111-111111111111', seats: 2, pickupLabel: undefined });
  });

  it('un trajet gratuit ne demande aucun paiement', async () => {
    api.getQuote.mockResolvedValue(quote({ priceXof: 0, subtotalXof: 0, commissionXof: 0, passengerPaysXof: 0, driverNetXof: 0, paymentRequired: false }));
    api.createReservation.mockResolvedValue({ id: 'b8', status: 'PENDING' });
    await renderWithClient(<TripDetail />);
    expect(await screen.findByText('Trajet gratuit : aucun paiement.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Envoyer la demande'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/booking/[id]', params: { id: 'b8' } }));
  });

  it('un trajet complet n’est pas réservable (places en direct)', async () => {
    api.getAvailableSeats.mockResolvedValue({ tripId: '11111111-1111-4111-8111-111111111111', status: 'SCHEDULED', seatsTotal: 4, seatsAvailable: 0, full: true, bookable: false, asOf: '' });
    await renderWithClient(<TripDetail />);
    expect(await screen.findByText(/n’est plus disponible à la réservation/)).toBeTruthy();
  });

  it('affiche l’erreur de réservation', async () => {
    api.createReservation.mockRejectedValue(new Error('Pas assez de places disponibles'));
    await renderWithClient(<TripDetail />);
    await fireEvent.press(await screen.findByLabelText('Continuer vers le paiement'));
    expect(await screen.findByText('Pas assez de places disponibles')).toBeTruthy();
    await act(async () => undefined);
  });
});
