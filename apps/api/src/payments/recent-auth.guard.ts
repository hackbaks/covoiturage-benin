import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

export const DEFAULT_REAUTH_MINUTES = 15;

/** Vrai si la dernière connexion par OTP (conservée à travers les rotations de jeton) est assez récente. */
export function isRecentlyAuthenticated(authenticatedAt: Date, now: Date, maxMinutes: number): boolean {
  return now.getTime() - authenticatedAt.getTime() <= maxMinutes * 60_000;
}

/**
 * Exige une authentification récente (OTP) pour les actions qui redirigent de l'argent (compte de reversement).
 * À utiliser après JwtAuthGuard. Réponse 403 `REAUTH_REQUIRED` : le client renvoie l'utilisateur vers la connexion.
 */
@Injectable()
export class RecentAuthGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const sessionId: string | undefined = req.user?.sessionId;
    if (!sessionId) throw new ForbiddenException({ message: 'Reconnexion requise', code: 'REAUTH_REQUIRED' });
    const configured = this.config.get('PAYOUT_ACCOUNT_REAUTH_MINUTES', { infer: true });
    const minutes = typeof configured === 'number' && configured > 0 ? configured : DEFAULT_REAUTH_MINUTES;
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId }, select: { authenticatedAt: true } });
    if (!session || !isRecentlyAuthenticated(session.authenticatedAt, new Date(), minutes)) {
      throw new ForbiddenException({ message: 'Reconnexion requise pour modifier le compte de reversement', code: 'REAUTH_REQUIRED' });
    }
    return true;
  }
}
