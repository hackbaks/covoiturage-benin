import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Journal des actions sensibles (consultation de pièces, décisions, suspensions). */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  record(
    actorId: string | null,
    action: string,
    target?: { type: string; id: string },
    metadata?: Prisma.InputJsonValue,
  ) {
    return this.prisma.auditLog.create({
      data: { actorId, action, targetType: target?.type, targetId: target?.id, metadata },
    });
  }
}
