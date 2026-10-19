import { BadRequestException, ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import { RateLimiter, ackErrorOf, parseJoin, parseSend } from './chat-input';

const ID = '3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b';

describe('validation des événements du chat', () => {
  it('exige un bookingId UUID', () => {
    expect(parseJoin({ bookingId: ID })).toEqual({ bookingId: ID });
    for (const bad of [null, undefined, 'x', {}, { bookingId: 5 }, { bookingId: 'pas-un-uuid' }]) expect(() => parseJoin(bad)).toThrow(BadRequestException);
  });

  it('refuse les clés du prototype comme message prédéfini', () => {
    for (const key of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      expect(() => parseSend({ bookingId: ID, predefinedKey: key })).toThrow('inconnu');
    }
    expect(parseSend({ bookingId: ID, predefinedKey: 'WHERE' })).toEqual({ bookingId: ID, predefinedKey: 'WHERE' });
  });

  it('refuse un corps non textuel ou énorme', () => {
    expect(() => parseSend({ bookingId: ID, body: 42 })).toThrow(BadRequestException);
    expect(() => parseSend({ bookingId: ID, body: { replace: 1 } })).toThrow(BadRequestException);
    expect(() => parseSend({ bookingId: ID, body: 'a'.repeat(1001) })).toThrow('trop long');
    expect(parseSend({ bookingId: ID, body: 'bonjour' }).body).toBe('bonjour');
  });
});

describe('ackErrorOf', () => {
  it('renvoie le message des erreurs métier et masque le reste', () => {
    expect(ackErrorOf(new ForbiddenException('Interdit'))).toBe('Interdit');
    expect(ackErrorOf(new InternalServerErrorException('chemin C:\\secret'))).toBe('Erreur interne');
    expect(ackErrorOf(new Error('Invalid prisma.message.create() invocation in /app/src/x.ts'))).toBe('Erreur interne');
  });
});

describe('RateLimiter', () => {
  it('limite par clé sur une fenêtre glissante', () => {
    const l = new RateLimiter(2, 1000);
    expect(l.allow('a', 0)).toBe(true);
    expect(l.allow('a', 10)).toBe(true);
    expect(l.allow('a', 20)).toBe(false);
    expect(l.allow('b', 20)).toBe(true);
    expect(l.allow('a', 1100)).toBe(true);
  });
});
