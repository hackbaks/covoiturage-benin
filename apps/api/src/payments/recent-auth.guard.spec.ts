import { ForbiddenException } from '@nestjs/common';
import { RecentAuthGuard, isRecentlyAuthenticated } from './recent-auth.guard';

const ctx = (user: unknown) => ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as never;
const guard = (authenticatedAt: Date | null, minutes = 15) =>
  new RecentAuthGuard(
    { authSession: { findUnique: async () => (authenticatedAt ? { authenticatedAt } : null) } } as never,
    { get: () => minutes } as never,
  );

describe('RecentAuthGuard', () => {
  it('accepte une connexion récente', async () => {
    await expect(guard(new Date(Date.now() - 60_000)).canActivate(ctx({ sessionId: 's' }))).resolves.toBe(true);
  });

  it('refuse (REAUTH_REQUIRED) une connexion plus ancienne que le délai', async () => {
    const error = await guard(new Date(Date.now() - 16 * 60_000)).canActivate(ctx({ sessionId: 's' })).catch((e) => e);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toMatchObject({ code: 'REAUTH_REQUIRED' });
  });

  it('refuse sans session connue', async () => {
    await expect(guard(null).canActivate(ctx({ sessionId: 's' }))).rejects.toBeInstanceOf(ForbiddenException);
    await expect(guard(new Date()).canActivate(ctx({}))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('calcule la fenêtre', () => {
    const now = new Date('2026-01-01T10:00:00Z');
    expect(isRecentlyAuthenticated(new Date('2026-01-01T09:50:00Z'), now, 15)).toBe(true);
    expect(isRecentlyAuthenticated(new Date('2026-01-01T09:40:00Z'), now, 15)).toBe(false);
  });
});
