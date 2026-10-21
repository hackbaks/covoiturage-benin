import { screen } from '@testing-library/react-native';
import React from 'react';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() }, useLocalSearchParams: jest.fn() }));
jest.mock('../src/api', () => require('../test-utils/setup').createApiMock());
jest.mock('../src/auth/store', () => ({ useAuth: (select?: (s: unknown) => unknown) => { const s = { user: { id: 'me', phone: '+2290197000000' } }; return select ? select(s) : s; } }));

import * as routerModule from 'expo-router';
import * as apiModule from '../src/api';
import Payment from '../app/payment/[bookingId]';
import ReceiptScreen, { receiptText } from '../app/receipt/[paymentId]';
import Replacement from '../app/replacement/[bookingId]';
import { setApiClientForTests } from '../src/api/instance';
import { searchAlternativesB } from '../src/api/stage8-passenger-b';
import { listSuspensionCancelledTrips } from '../src/api/stage8-vehicles';
import { commissionRulesLine, reservationCurrency } from '../src/booking/currency';
import { future, quote, renderWithClient, reservation } from '../test-utils/setup';

const api = apiModule as unknown as Record<string, jest.Mock>;
const { useLocalSearchParams } = routerModule as unknown as { useLocalSearchParams: jest.Mock };

beforeEach(() => {
  for (const m of Object.values(api)) if (jest.isMockFunction(m)) m.mockReset();
  api.httpStatus.mockReturnValue(null);
  api.apiErrorMessage.mockImplementation((e: unknown) => (e as Error).message);
});
afterEach(() => setApiClientForTests(null));

describe('devise et version : logique pure', () => {
  it('lit la devise à la racine, puis dans le trajet, sinon rien', () => {
    expect(reservationCurrency({ currencyCode: 'GHS', trip: { currencyCode: 'XOF' } } as never)).toBe('GHS');
    expect(reservationCurrency({ trip: { currencyCode: 'XAF' } } as never)).toBe('XAF');
    expect(reservationCurrency({ trip: {} } as never)).toBeUndefined();
    expect(reservationCurrency(undefined)).toBeUndefined();
  });
  it('formule les règles appliquées, version 0 comprise', () => {
    expect(commissionRulesLine(3)).toBe('Règles appliquées : commission v3');
    expect(commissionRulesLine(0)).toBe('Règles appliquées : commission v0');
    expect(commissionRulesLine(undefined)).toBeNull();
    expect(commissionRulesLine(null)).toBeNull();
  });
});

describe('B6 — filtre serveur cancelReason', () => {
  const trip = (id: string) => ({ id, originLabel: 'A', destinationLabel: 'B', departureAt: '2026-06-20T08:00:00Z', cancelReason: 'DRIVER_SUSPENDED' });
  it('envoie le filtre et pagine jusqu’au total, sans plafond de pages', async () => {
    const get = jest.fn(async (_url: string, cfg: { params: { skip: number } }) => {
      const all = Array.from({ length: 320 }, (_, i) => trip(`t${i}`));
      return { data: { items: all.slice(cfg.params.skip, cfg.params.skip + 50), total: 320 } };
    });
    setApiClientForTests({ http: { get } } as never);
    const res = await listSuspensionCancelledTrips();
    expect(res).toHaveLength(320);
    expect(get).toHaveBeenCalledTimes(7);
    expect(get).toHaveBeenCalledWith('/trips', { params: { status: 'CANCELLED', take: 50, skip: 0, cancelReason: 'DRIVER_SUSPENDED,DOCUMENT_EXPIRED' } });
  });
  it('s’arrête sur une page vide', async () => {
    const get = jest.fn(async () => ({ data: { items: [], total: 10 } }));
    setApiClientForTests({ http: { get } } as never);
    expect(await listSuspensionCancelledTrips()).toEqual([]);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe('remplacement : devise de chaque proposition', () => {
  const raw = (id: string, currencyCode?: string) => ({ offerId: id, tripId: `t${id}`, trip: { id: `t${id}`, originLabel: 'Cotonou', destinationLabel: 'Lomé', departureAt: future(300), seatsAvailable: 2, fareXof: 2000, driver: { firstName: 'Awa', rating: 4.5 } }, ...(currencyCode ? { currencyCode } : {}) });
  it('conserve currencyCode dans la proposition', async () => {
    setApiClientForTests({ http: { get: jest.fn(async () => ({ data: [raw('1', 'GHS'), raw('2')] })) } } as never);
    const offers = await searchAlternativesB('b1');
    expect(offers.map((o) => o.currencyCode)).toEqual(['GHS', null]);
  });
  it('affiche le prix dans la devise de la proposition, sans charger le trajet', async () => {
    useLocalSearchParams.mockReturnValue({ bookingId: 'b1' });
    api.searchAlternativesB.mockResolvedValue([{ id: 'o1', tripId: 't9', status: 'OFFERED', originLabel: 'A', destinationLabel: 'B', departureAt: future(300), seatsAvailable: 2, fareXof: 2000, driverFirstName: 'Awa', driverRating: 4, currencyCode: 'GHS' }]);
    api.reservationDetail.mockResolvedValue(reservation({ status: 'CANCELLED', currencyCode: 'XOF' }));
    await renderWithClient(<Replacement />);
    expect(await screen.findByText(/2 000 GHS par place/)).toBeTruthy();
    expect(api.getTrip).not.toHaveBeenCalled();
  });
});

describe('paiement : devise de la réservation', () => {
  it('prend la devise de la réservation avant celle du devis', async () => {
    useLocalSearchParams.mockReturnValue({ bookingId: 'b1' });
    api.reservationDetail.mockResolvedValue(reservation({ status: 'AWAITING_PAYMENT', expiresAt: future(10), currencyCode: 'GHS' }));
    api.getQuote.mockResolvedValue(quote({ currencyCode: 'XOF', passengerPaysXof: 2000 }));
    await renderWithClient(<Payment />);
    expect((await screen.findAllByText(/2 000 GHS/)).length).toBeGreaterThan(0);
  });
});

describe('reçu : devise et règles issues du reçu', () => {
  const receipt = (over: Record<string, unknown> = {}) => ({
    receiptNumber: 'REC-1', issuedAt: '2026-01-01T10:00:00Z', paymentId: 'pay1', status: 'HELD', trip: { id: 't1', from: 'Cotonou', to: 'Lomé', departureAt: '2026-01-02T10:00:00Z', seats: 2, pricePerSeatXof: 1000 },
    passenger: 'Koffi', driver: 'Awa', method: 'MTN_MOMO', payerPhoneMasked: null, amounts: { subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2000, driverNetXof: 1800, refundedXof: 0 },
    refunds: [], payout: null, currencyCode: 'GHS', commissionVersion: 5, ...over,
  });
  it('sans paramètre de route : devise et version viennent du reçu, le trajet n’est pas chargé', async () => {
    useLocalSearchParams.mockReturnValue({ paymentId: 'pay1' });
    api.getReceipt.mockResolvedValue(receipt());
    await renderWithClient(<ReceiptScreen />);
    expect(await screen.findByText('Règles appliquées : commission v5')).toBeTruthy();
    expect(screen.getAllByText(/2 000 GHS/).length).toBeGreaterThan(0);
    expect(api.getTrip).not.toHaveBeenCalled();
  });
  it('repli sur le trajet si le reçu n’a pas de devise, et pas de ligne sans version', async () => {
    useLocalSearchParams.mockReturnValue({ paymentId: 'pay1' });
    api.getReceipt.mockResolvedValue(receipt({ currencyCode: undefined, commissionVersion: undefined }));
    api.getTrip.mockResolvedValue({ id: 't1', currencyCode: 'XAF' });
    await renderWithClient(<ReceiptScreen />);
    expect((await screen.findAllByText(/2 000 FCFA/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Règles appliquées/)).toBeNull();
  });
  it('le texte partagé reprend la version du reçu', () => {
    expect(receiptText(receipt() as never, 'GHS')).toContain('Règles appliquées : commission v5');
    expect(receiptText(receipt({ commissionVersion: undefined }) as never, 'GHS')).not.toContain('Règles appliquées');
  });
});
