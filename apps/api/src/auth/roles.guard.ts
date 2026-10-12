import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminRoleType } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import type { Env } from '../config/env';

const ROLES_KEY = 'admin_roles';

/**
 * Restreint une route aux rôles d'administration listés (SUPER_ADMIN est toujours autorisé).
 * Sans liste (`@AdminRoles()`), seul SUPER_ADMIN passe. Sans décorateur, tout administrateur passe.
 */
export const AdminRoles = (...roles: AdminRoleType[]) => SetMetadata(ROLES_KEY, roles);

/** À utiliser après JwtAuthGuard : `@UseGuards(JwtAuthGuard, RolesGuard)`. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed = this.reflector.getAllAndOverride<AdminRoleType[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const req = context.switchToHttp().getRequest();
    const userId: string | undefined = req.user?.id;
    if (!userId) throw new ForbiddenException();

    const admin = await this.prisma.adminRole.findUnique({ where: { userId } });
    if (!admin) throw new ForbiddenException();
    if (admin.role !== AdminRoleType.SUPER_ADMIN && allowed && !allowed.includes(admin.role)) {
      throw new ForbiddenException();
    }

    // Authentification récente exigée : au-delà, l'administrateur doit se reconnecter par OTP.
    const session = await this.prisma.authSession.findUnique({ where: { id: req.user.sessionId }, select: { authenticatedAt: true } });
    const maxMs = this.config.get('ADMIN_SESSION_MAX_HOURS', { infer: true }) * 3_600_000;
    if (!session || Date.now() - session.authenticatedAt.getTime() > maxMs) {
      throw new ForbiddenException({ message: 'Reconnexion requise', code: 'REAUTH_REQUIRED' });
    }
    req.adminRole = admin.role;
    return true;
  }
}
