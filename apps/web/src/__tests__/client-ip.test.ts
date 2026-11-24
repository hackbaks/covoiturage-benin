import { describe, expect, it } from 'vitest';
import { clientIp, forwardedHeaders, trustedHops } from '@/lib/client-ip';

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });

describe('clientIp : on compte depuis la droite (adresse ajoutée par notre proxy)', () => {
  it('avec un proxy de confiance, retient la dernière entrée et ignore ce que le visiteur a écrit à gauche', () => {
    // Le visiteur envoie « X-Forwarded-For: 1.1.1.1 » pour se faire passer pour quelqu'un d'autre ;
    // notre proxy ajoute l'adresse réellement vue.
    expect(clientIp(h({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7' }), 1)).toBe('203.0.113.7');
  });

  it("n'est pas trompé par une longue liste forgée", () => {
    expect(clientIp(h({ 'x-forwarded-for': '9.9.9.9, 8.8.8.8, 7.7.7.7, 203.0.113.7' }), 1)).toBe('203.0.113.7');
  });

  it('avec deux proxys de confiance, retient l’avant-dernière entrée', () => {
    expect(clientIp(h({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7, 10.0.0.2' }), 2)).toBe('203.0.113.7');
  });

  it('une valeur unique est retenue (proxy qui écrase l’en-tête)', () => {
    expect(clientIp(h({ 'x-forwarded-for': '203.0.113.7' }), 1)).toBe('203.0.113.7');
  });

  it('accepte IPv6', () => {
    expect(clientIp(h({ 'x-forwarded-for': '1.1.1.1, 2001:db8::1' }), 1)).toBe('2001:db8::1');
  });

  it("refuse plus de proxys que d'entrées, et toute valeur qui n'est pas une adresse IP", () => {
    expect(clientIp(h({ 'x-forwarded-for': '203.0.113.7' }), 2)).toBeNull();
    expect(clientIp(h({ 'x-forwarded-for': '1.1.1.1, pas-une-ip' }), 1)).toBeNull();
    expect(clientIp(h({ 'x-forwarded-for': '1.2.3.4\r\nSet-Cookie: x=1' }), 1)).toBeNull();
    expect(clientIp(h({ 'x-forwarded-for': '1.1.1.1, 999.1.1.1' }), 1)).toBeNull();
  });

  it('ne lit pas X-Real-IP, qu’un visiteur peut aussi forger', () => {
    expect(clientIp(h({ 'x-real-ip': '198.51.100.4' }), 1)).toBeNull();
  });

  it('renvoie null sans en-tête', () => {
    expect(clientIp(h({}), 1)).toBeNull();
    expect(forwardedHeaders(h({}), 1)).toEqual({});
  });
});

describe('trustedHops', () => {
  it('vaut 1 par défaut et pour toute valeur invalide', () => {
    for (const v of [undefined, '', 'abc', '0', '-1', '2.5', '9']) expect(trustedHops(v)).toBe(1);
  });
  it('lit un nombre valide', () => {
    expect(trustedHops('2')).toBe(2);
  });
});

describe('forwardedHeaders', () => {
  it("n'expose qu'une seule adresse, dans l'en-tête X-Forwarded-For", () => {
    expect(forwardedHeaders(h({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7' }), 1)).toEqual({ 'X-Forwarded-For': '203.0.113.7' });
  });
});
