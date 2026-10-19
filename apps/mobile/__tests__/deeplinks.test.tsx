import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import * as ExpoCrypto from 'expo-crypto';
import * as routerModule from 'expo-router';
import { getTrip, reservationDetail, userRatings } from '../src/api';
import { InvalidIdError, isUuid, requireUuidParam, uuidSegment } from '../src/lib/ids';
import { IDEMPOTENCY_PATTERN, newIdempotencyKey } from '../src/lib/payment';
import { withUuidParams } from '../src/ui/InvalidLink';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) }, useLocalSearchParams: jest.fn() }));
const { router, useLocalSearchParams } = routerModule as unknown as { router: { back: jest.Mock; replace: jest.Mock; canGoBack: jest.Mock }; useLocalSearchParams: jest.Mock };

const GOOD = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const BAD = ['', 'abc', '../admin/roles', 'b1; DROP', `${GOOD}/x`, 'ffffffff-ffff-ffff-ffff-fffffffffff'];

describe('ids', () => {
  it('reconnaît les UUID et rejette le reste', () => {
    expect(isUuid(GOOD)).toBe(true);
    for (const b of BAD) expect(isUuid(b)).toBe(false);
    expect(isUuid(undefined)).toBe(false);
    expect(isUuid(42)).toBe(false);
  });
  it('requireUuidParam accepte un tableau (lien profond) et renvoie null si invalide', () => {
    expect(requireUuidParam(GOOD)).toBe(GOOD);
    expect(requireUuidParam([GOOD, 'x'])).toBe(GOOD);
    expect(requireUuidParam(['x', GOOD])).toBeNull();
    expect(requireUuidParam(undefined)).toBeNull();
  });
  it('uuidSegment lève InvalidIdError', () => {
    expect(uuidSegment(GOOD)).toBe(GOOD);
    expect(() => uuidSegment('../x')).toThrow(InvalidIdError);
  });
});

describe('fonctions d’API : identifiant validé avant toute requête', () => {
  it('refuse un identifiant invalide sans appeler le réseau', () => {
    expect(() => getTrip('../admin')).toThrow(InvalidIdError);
    expect(() => reservationDetail('x')).toThrow(InvalidIdError);
    expect(() => userRatings('me')).toThrow(InvalidIdError);
  });
});

describe('withUuidParams', () => {
  const Inner = jest.fn(() => <Text>contenu</Text>);
  const Guarded = withUuidParams(Inner, ['id'], ['tripId']);
  beforeEach(() => Inner.mockClear());

  it('affiche l’écran quand les identifiants sont valides (optionnel absent ou valide)', async () => {
    useLocalSearchParams.mockReturnValue({ id: GOOD });
    await render(<Guarded />);
    expect(screen.getByText('contenu')).toBeTruthy();
    useLocalSearchParams.mockReturnValue({ id: GOOD, tripId: GOOD });
    await render(<Guarded />);
    expect(Inner).toHaveBeenCalledTimes(2);
  });

  it.each([[{ id: 'abc' }], [{}], [{ id: GOOD, tripId: '../x' }], [{ id: ['zzz'] }]])('affiche « Lien invalide » sans rendre l’écran : %j', async (params) => {
    useLocalSearchParams.mockReturnValue(params);
    await render(<Guarded />);
    expect(screen.getByText('Lien invalide')).toBeTruthy();
    expect(Inner).not.toHaveBeenCalled();
  });

  it('le bouton Retour revient en arrière, ou à l’accueil sans historique', async () => {
    useLocalSearchParams.mockReturnValue({ id: 'abc' });
    await render(<Guarded />);
    await fireEvent.press(screen.getByText('Retour'));
    expect(router.back).toHaveBeenCalled();
    router.canGoBack.mockReturnValueOnce(false);
    await fireEvent.press(screen.getByText('Retour'));
    expect(router.replace).toHaveBeenCalledWith('/');
  });
});

describe('clé d’idempotence', () => {
  it('vient du générateur cryptographique natif, sans repli sur Math.random', () => {
    const rnd = jest.spyOn(Math, 'random');
    const spy = jest.spyOn(ExpoCrypto, 'getRandomBytes');
    const key = newIdempotencyKey();
    expect(spy).toHaveBeenCalledWith(8);
    expect(rnd).not.toHaveBeenCalled();
    expect(key).toMatch(IDEMPOTENCY_PATTERN);
    rnd.mockRestore();
    spy.mockRestore();
  });
});
