import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AdminRoleType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const ROLES_KEY = 'admin_roles';

/** Restreint une route aux rôles d'administration listés (SUPER_ADMIN est toujours autorisé). */
export const AdminRoles = (...roles: AdminRoleType[]) => SetMetadata(ROLES_KEY, roles);

/** À utiliser après JwtAuthGuard : `@UseGuards(JwtAuthGuard, RolesGuard)`. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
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
    if (admin.role !== AdminRoleType.SUPER_ADMIN && allowed?.length && !allowed.includes(admin.role)) {
      throw new ForbiddenException();
    }
    req.adminRole = admin.role;
    return true;
  }
}
