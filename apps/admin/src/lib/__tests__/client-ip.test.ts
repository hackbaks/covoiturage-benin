import { describe, expect, it } from 'vitest';
import { clientIp, forwardedHeaders } from '../client-ip';

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });

describe('clientIp', () => {
  it('prend la première adresse de la chaîne X-Forwarded-For (le visiteur, avant les proxys)', () => {
    expect(clientIp(h({ 'x-forwarded-for': '203.0.113.7, 10.0.0.2, 10.0.0.1' }))).toBe('203.0.113.7');
  });

  it('accepte IPv6', () => {
    expect(clientIp(h({ 'x-forwarded-for': '2001:db8::1' }))).toBe('2001:db8::1');
  });

  it('se rabat sur X-Real-IP', () => {
    expect(clientIp(h({ 'x-real-ip': '198.51.100.4' }))).toBe('198.51.100.4');
  });

  it("refuse une valeur qui n'est pas une adresse IP (aucune injection d'en-tête)", () => {
    expect(clientIp(h({ 'x-forwarded-for': 'pas-une-ip' }))).toBeNull();
    expect(clientIp(h({ 'x-forwarded-for': '1.2.3.4\r\nSet-Cookie: x=1' }))).toBeNull();
    expect(clientIp(h({ 'x-forwarded-for': '999.1.1.1' }))).toBeNull();
  });

  it('renvoie null sans en-tête', () => {
    expect(clientIp(h({}))).toBeNull();
    expect(forwardedHeaders(h({}))).toEqual({});
  });
});

describe('forwardedHeaders', () => {
  it("n'expose que l'en-tête X-Forwarded-For", () => {
    expect(forwardedHeaders(h({ 'x-forwarded-for': '203.0.113.7' }))).toEqual({ 'X-Forwarded-For': '203.0.113.7' });
  });
});
