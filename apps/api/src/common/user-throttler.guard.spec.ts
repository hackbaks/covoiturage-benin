import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { UserThrottlerGuard } from './user-throttler.guard';

describe('UserThrottlerGuard', () => {
  const jwt = new JwtService({ secret: 's'.repeat(32) });
  const guard = new UserThrottlerGuard({ throttlers: [{ ttl: 1000, limit: 1 }] } as any, {} as any, new Reflector(), jwt);
  const tracker = (req: object) => (guard as any).getTracker(req) as Promise<string>;

  it('identifie l’utilisateur par son jeton signé, quelle que soit l’IP', async () => {
    const token = await jwt.signAsync({ sub: 'u1', sid: 's1' });
    expect(await tracker({ ip: '1.1.1.1', headers: { authorization: `Bearer ${token}` } })).toBe('user:u1');
    expect(await tracker({ ip: '2.2.2.2', headers: { authorization: `Bearer ${token}` } })).toBe('user:u1');
  });

  it('retombe sur l’IP sans jeton, avec un jeton forgé, expiré ou signé par un autre secret', async () => {
    const other = await new JwtService({ secret: 'x'.repeat(32) }).signAsync({ sub: 'intrus' });
    const expired = await jwt.signAsync({ sub: 'u2' }, { expiresIn: '-10s' });
    for (const authorization of [undefined, 'Bearer n.importe.quoi', `Bearer ${other}`, `Bearer ${expired}`, 'Basic abc']) {
      expect(await tracker({ ip: '3.3.3.3', headers: { authorization } })).toBe('ip:3.3.3.3');
    }
  });

  it('deux utilisateurs derrière la même IP ont des compteurs distincts', async () => {
    const a = await jwt.signAsync({ sub: 'a' });
    const b = await jwt.signAsync({ sub: 'b' });
    const ta = await tracker({ ip: '9.9.9.9', headers: { authorization: `Bearer ${a}` } });
    const tb = await tracker({ ip: '9.9.9.9', headers: { authorization: `Bearer ${b}` } });
    expect(ta).not.toBe(tb);
  });
});
