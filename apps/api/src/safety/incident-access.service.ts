import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminRoleType } from '@prisma/client';
import type { AuthUser } from '../auth/jwt-auth.guard';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Rôle d'administration de l'utilisateur connecté. Les routes d'incidents servent aussi bien aux utilisateurs qu'à l'équipe :
 * le contrôle de rôle ne peut donc pas être un garde de route. Un administrateur doit s'être authentifié récemment (comme
 * pour `RolesGuard`) pour agir en tant que tel.
 */
@Injectable()
export class IncidentAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async staffRole(viewer: AuthUser): Promise<AdminRoleType | null> {
    const admin = await this.prisma.adminRole.findUnique({ where: { userId: viewer.id } });
    if (!admin) return null;
    const session = await this.prisma.authSession.findUnique({ where: { id: viewer.sessionId }, select: { authenticatedAt: true } });
    const maxMs = this.config.get('ADMIN_SESSION_MAX_HOURS', { infer: true }) * 3_600_000;
    if (!session || Date.now() - session.authenticatedAt.getTime() > maxMs) {
      throw new ForbiddenException({ message: 'Reconnexion requise', code: 'REAUTH_REQUIRED' });
    }
    return admin.role;
  }
}
