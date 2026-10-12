import { describe, expect, it } from 'vitest';
import { ACCESS_MAX_AGE, cookieOptions, isTokenPair, REFRESH_MAX_AGE, withCookie } from '../session';

describe('cookieOptions', () => {
  it('rend les cookies illisibles par le navigateur et limités au même site', () => {
    expect(cookieOptions(60, true)).toMatchObject({ httpOnly: true, sameSite: 'strict', secure: true, path: '/', maxAge: 60 });
  });

  it("n'impose pas HTTPS en développement", () => {
    expect(cookieOptions(60, false).secure).toBe(false);
  });

  it("le jeton d'accès expire avant le JWT (15 min) et la session dure 12 h", () => {
    expect(ACCESS_MAX_AGE).toBeLessThan(15 * 60);
    expect(REFRESH_MAX_AGE).toBe(12 * 3600);
  });
});

describe('isTokenPair', () => {
  it.each([
    [{ accessToken: 'a', refreshToken: 'b' }, true],
    [{ accessToken: 'a' }, false],
    [null, false],
    ['x', false],
    [{ accessToken: 1, refreshToken: 2 }, false],
  ])('%j → %s', (v, ok) => {
    expect(isTokenPair(v)).toBe(ok);
  });
});

describe('withCookie', () => {
  it('ajoute un cookie à un en-tête vide', () => {
    expect(withCookie(null, 'a', '1')).toBe('a=1');
  });

  it('remplace un cookie existant sans toucher aux autres', () => {
    expect(withCookie('a=old; b=2', 'a', 'new')).toBe('b=2; a=new');
  });

  it("ne confond pas deux cookies dont l'un préfixe l'autre", () => {
    expect(withCookie('cb_access_x=1', 'cb_access', '2')).toBe('cb_access_x=1; cb_access=2');
  });
});
