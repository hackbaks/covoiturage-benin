import { isOwnedStorageKey } from './storage-keys';

const U = '11111111-1111-4111-8111-111111111111';
const V = '22222222-2222-4222-8222-222222222222';
const F = '33333333-3333-4333-8333-333333333333';

describe('isOwnedStorageKey', () => {
  it('accepte la forme exacte produite par les URL d’envoi', () => {
    expect(isOwnedStorageKey(`identity/${U}/${F}.jpg`, 'identity', U)).toBe(true);
    expect(isOwnedStorageKey(`drivers/${U}/${F}.pdf`, 'drivers', U)).toBe(true);
    expect(isOwnedStorageKey(`users/${U}/${F}.png`, 'users', U)).toBe(true);
    expect(isOwnedStorageKey(`vehicles/${U}/${V}/${F}.jpg`, 'vehicles', U, V)).toBe(true);
  });

  it('refuse le préfixe d’un autre utilisateur ou d’un autre espace', () => {
    expect(isOwnedStorageKey(`identity/${V}/${F}.jpg`, 'identity', U)).toBe(false);
    expect(isOwnedStorageKey(`drivers/${U}/${F}.jpg`, 'identity', U)).toBe(false);
  });

  it('refuse les traversées de chemin, sous-dossiers, extensions et noms inattendus', () => {
    expect(isOwnedStorageKey(`identity/${U}/../${V}/${F}.jpg`, 'identity', U)).toBe(false);
    expect(isOwnedStorageKey(`identity/${U}/sous/${F}.jpg`, 'identity', U)).toBe(false);
    expect(isOwnedStorageKey(`identity/${U}/${F}.html`, 'identity', U)).toBe(false);
    expect(isOwnedStorageKey(`identity/${U}/${F}.jpg/x`, 'identity', U)).toBe(false);
    expect(isOwnedStorageKey(`identity/${U}/fichier.jpg`, 'identity', U)).toBe(false);
    expect(isOwnedStorageKey(`identity/${U}/${F}.jpg\n`, 'identity', U)).toBe(false);
  });

  it('refuse un identifiant contenant un séparateur ou vide', () => {
    expect(isOwnedStorageKey(`identity/a/b/${F}.jpg`, 'identity', 'a/b')).toBe(false);
    expect(isOwnedStorageKey(`identity//${F}.jpg`, 'identity', '')).toBe(false);
  });
});
