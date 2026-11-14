import { describe, expect, it } from 'vitest';
import { ACCESS_MAX_AGE, REFRESH_MAX_AGE, cookieOptions, isSameOrigin, isTokenPair, withCookie } from '@/lib/session';

describe('Session', () => {
  it('les cookies sont httpOnly, du site, et sécurisés en production seulement', () => {
    expect(cookieOptions(10, true)).toEqual({ httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 10 });
    expect(cookieOptions(10, false).secure).toBe(false);
  });

  it("le jeton d'accès expire avant le JWT (15 min) et la session dure 30 jours", () => {
    expect(ACCESS_MAX_AGE).toBeLessThan(15 * 60);
    expect(REFRESH_MAX_AGE).toBe(30 * 24 * 3600);
  });

  it('reconnaît une paire de jetons valide', () => {
    expect(isTokenPair({ accessToken: 'a', refreshToken: 'b' })).toBe(true);
    expect(isTokenPair({ accessToken: 'a' })).toBe(false);
    expect(isTokenPair(null)).toBe(false);
  });

  it('remplace un cookie sans toucher aux autres', () => {
    expect(withCookie('a=1; b=2', 'a', '9')).toBe('b=2; a=9');
    expect(withCookie(null, 'a', '9')).toBe('a=9');
  });

  it("n'accepte que l'origine du site pour les écritures", () => {
    expect(isSameOrigin('https://app.exemple.bj', 'app.exemple.bj')).toBe(true);
    expect(isSameOrigin('https://autre.example', 'app.exemple.bj')).toBe(false);
    expect(isSameOrigin(null, 'app.exemple.bj')).toBe(false);
    expect(isSameOrigin('pas une url', 'app.exemple.bj')).toBe(false);
  });
});
