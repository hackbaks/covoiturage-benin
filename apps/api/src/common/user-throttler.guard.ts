import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { InjectThrottlerOptions, InjectThrottlerStorage, ThrottlerGuard, ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';

/**
 * Limitation de débit par utilisateur authentifié, avec repli sur l'adresse IP. Derrière un CGNAT (opérateurs mobiles),
 * des centaines d'abonnés partagent une IP : une limite par IP les pénalise tous, ou n'en retient aucun.
 * Ce garde s'exécute AVANT le garde d'authentification : il vérifie lui-même la signature du jeton (sans base de données).
 * Un jeton absent, invalide ou expiré retombe sur l'IP, donc un jeton forgé ne permet pas d'échapper à la limite.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwt: JwtService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    const header: unknown = req?.headers?.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      try {
        const payload = await this.jwt.verifyAsync<{ sub?: string }>(header.slice(7), { algorithms: ['HS256'] });
        if (typeof payload.sub === 'string' && payload.sub) return `user:${payload.sub}`;
      } catch {
        // jeton invalide : repli sur l'IP
      }
    }
    return `ip:${req?.ip ?? req?.ips?.[0] ?? 'unknown'}`;
  }
}
