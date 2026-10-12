import { chatUrl, mergeMessages } from '../src/chat/useChat';
import { shouldSend } from '../src/driver/useTripTracking';
import { FALLBACK_EMERGENCY_NUMBERS, telUrl } from '../src/lib/emergency';
import { isValidPlate, parseFrDate, parseXof, vehicleError } from '../src/lib/input';
import { resolveApiUrl } from '../src/config';
import { routeForNotification } from '../src/push/register';
import type { Message } from '../src/api/types';

jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn(), addNotificationResponseReceivedListener: jest.fn(), AndroidImportance: { HIGH: 4 } }));
jest.mock('expo-device', () => ({ isDevice: false }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: {} } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const msg = (id: string, at: string): Message => ({ id, senderId: 'u', body: id, predefinedKey: null, createdAt: at });

describe('parseFrDate', () => {
  it('lit une date française et la place en fin de journée, heure du Bénin', () => {
    expect(parseFrDate('31/12/2027')).toBe('2027-12-31T22:59:00.000Z');
    expect(parseFrDate('1.2.2027')).toBe('2027-02-01T22:59:00.000Z');
  });
  it('refuse les dates qui n’existent pas ou mal écrites', () => {
    for (const bad of ['31/02/2027', '00/01/2027', '12/13/2027', '2027-12-31', 'demain', '', '1/1/27']) expect(parseFrDate(bad)).toBeNull();
  });
});

describe('saisies', () => {
  it('plaque : mêmes règles que l’API', () => {
    expect(isValidPlate('AB 1234 RB')).toBe(true);
    expect(isValidPlate('ab')).toBe(false);
    expect(isValidPlate('AB;1234')).toBe(false);
  });
  it('montant en FCFA', () => {
    expect(parseXof('1 500')).toBe(1500);
    expect(parseXof('1 500')).toBe(1500);
    expect(parseXof('15,50')).toBeNull();
    expect(parseXof('abc')).toBeNull();
    expect(parseXof('')).toBeNull();
  });
  it('véhicule', () => {
    const ok = { plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 3 };
    expect(vehicleError(ok)).toBeNull();
    expect(vehicleError({ ...ok, brand: ' ' })).toContain('obligatoires');
    expect(vehicleError({ ...ok, seats: 0 })).toContain('places');
    expect(vehicleError({ ...ok, plate: '!!' })).toContain('Plaque');
  });
});

describe('urgence', () => {
  it('ne compose que de vrais numéros', () => {
    expect(telUrl('117')).toBe('tel:117');
    expect(telUrl('+229 21 30 00 00')).toBe('tel:+22921300000');
    expect(telUrl('117;rm -rf')).toBeNull();
    expect(telUrl('')).toBeNull();
    expect(telUrl('tel:117')).toBeNull();
  });
  it('dispose de numéros de repli utilisables hors ligne', () => {
    expect(FALLBACK_EMERGENCY_NUMBERS.length).toBeGreaterThanOrEqual(3);
    for (const n of FALLBACK_EMERGENCY_NUMBERS) expect(telUrl(n.number)).not.toBeNull();
  });
});

describe('messages', () => {
  it('fusionne sans doublon et trie par date (temps réel + liste)', () => {
    const a = [msg('1', '2026-10-13T07:00:00Z'), msg('3', '2026-10-13T07:02:00Z')];
    const b = [msg('2', '2026-10-13T07:01:00Z'), msg('3', '2026-10-13T07:02:00Z')];
    expect(mergeMessages(a, b).map((m) => m.id)).toEqual(['1', '2', '3']);
  });
  it('déduit l’adresse du chat temps réel de celle de l’API', () => {
    expect(chatUrl('https://api.covoiturage.bj/api/v1')).toBe('https://api.covoiturage.bj/chat');
    expect(chatUrl('http://10.0.2.2:3000/api/v1/')).toBe('http://10.0.2.2:3000/chat');
  });
});

describe('suivi de position', () => {
  it('limite la fréquence d’envoi', () => {
    expect(shouldSend(null, 1000)).toBe(true);
    expect(shouldSend(1000, 5000)).toBe(false);
    expect(shouldSend(1000, 16_000)).toBe(true);
  });
});

describe('notifications : destination au toucher', () => {
  it('mène à l’écran concerné', () => {
    expect(routeForNotification({ type: 'NEW_MESSAGE', bookingId: 'b1' })).toEqual({ pathname: '/chat/[bookingId]', params: { bookingId: 'b1' } });
    expect(routeForNotification({ type: 'BOOKING_ACCEPTED', bookingId: 'b1' })).toEqual({ pathname: '/booking/[id]', params: { id: 'b1' } });
    expect(routeForNotification({ type: 'BOOKING_REQUESTED', tripId: 't1' })).toEqual({ pathname: '/driver/trip/[id]', params: { id: 't1' } });
    expect(routeForNotification({ type: 'REVIEW_REQUEST', bookingId: 'b1' })?.pathname).toBe('/review/[bookingId]');
  });
  it('ignore ce qui est incomplet, inconnu ou mal typé (une notification ne doit jamais faire planter)', () => {
    expect(routeForNotification(undefined)).toBeNull();
    expect(routeForNotification({ type: 'NEW_MESSAGE' })).toBeNull();
    expect(routeForNotification({ type: 'NEW_MESSAGE', bookingId: 42 })).toBeNull();
    expect(routeForNotification({ type: 'INCONNU', bookingId: 'b1' })).toBeNull();
  });
});

describe('configuration', () => {
  it('refuse HTTP en production', () => {
    expect(() => resolveApiUrl('http://api.example.com/api/v1', false)).toThrow('https');
    expect(() => resolveApiUrl(undefined, false)).toThrow('https');
  });
  it('accepte HTTP en développement et retire la barre finale', () => {
    expect(resolveApiUrl('http://10.0.2.2:3000/api/v1/', true)).toBe('http://10.0.2.2:3000/api/v1');
    expect(resolveApiUrl('https://api.covoiturage.bj/api/v1', false)).toBe('https://api.covoiturage.bj/api/v1');
  });
});
