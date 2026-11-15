import type { PrismaService } from '../../prisma/prisma.service';
import type { OperationStore } from './fedapay.provider';

/** Mémoire durable des opérations FedaPay (table ProviderOperation). `save` ne modifie jamais une clé déjà enregistrée. */
export class PrismaOperationStore implements OperationStore {
  constructor(private readonly prisma: PrismaService) {}

  async get(key: string): Promise<string | null> {
    const row = await this.prisma.providerOperation.findUnique({ where: { key }, select: { providerId: true } });
    return row?.providerId ?? null;
  }

  async save(key: string, kind: 'CHARGE' | 'REFUND' | 'PAYOUT', providerId: string): Promise<void> {
    await this.prisma.providerOperation.upsert({ where: { key }, create: { key, kind, providerId }, update: {} });
  }
}
