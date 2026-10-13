import type { PrismaService } from '../prisma/prisma.service';

const FINANCE_VIEWERS = ['SUPER_ADMIN', 'FINANCE', 'SUPPORT'];

/** Administrateurs autorisés à consulter un paiement qui n'est pas le leur. */
export async function canViewFinance(prisma: PrismaService, userId: string): Promise<boolean> {
  const admin = await prisma.adminRole.findUnique({ where: { userId } });
  return !!admin && FINANCE_VIEWERS.includes(admin.role);
}
