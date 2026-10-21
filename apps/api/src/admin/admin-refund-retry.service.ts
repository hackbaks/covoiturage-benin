import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SettlementService } from '../payments/settlement.service';
import { PrismaService } from '../prisma/prisma.service';
import { CANCELLATION_REFUND_WHERE, SUSPENSION_CAUSES } from '../trips/trip-cancellation';
import { AuditService } from './audit.service';

export interface RefundRetryResult {
  /** Remboursements en échec remis en file (tentatives remises à zéro). */
  requeued: number;
  /** Remboursements du trajet déjà versés : jamais repris. */
  alreadyDone: number;
}

/**
 * Reprise, par le back-office, des remboursements restés en échec après l'annulation d'un trajet par suspension (écran A13).
 * Ne calcule aucun montant et n'appelle jamais le prestataire autrement que par `SettlementService` (verrou de ligne,
 * clé d'idempotence = identifiant du remboursement) : un remboursement DONE n'est jamais repris, ni payé deux fois.
 */
@Injectable()
export class AdminRefundRetryService {
  private readonly logger = new Logger(AdminRefundRetryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settlement: SettlementService,
    private readonly audit: AuditService,
  ) {}

  async retry(adminId: string, tripId: string): Promise<RefundRetryResult> {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { id: true, cancelReason: true } });
    if (!trip) throw new NotFoundException('Trajet introuvable');
    if (!trip.cancelReason || !SUSPENSION_CAUSES.includes(trip.cancelReason)) {
      throw new ConflictException("Ce trajet n'a pas été annulé par une suspension : aucun remboursement à reprendre ici");
    }
    // Mêmes remboursements que ceux comptés par la file A13 : dus à l'annulation, de réservations annulées par la suspension.
    const where: Prisma.RefundWhereInput = {
      AND: [
        CANCELLATION_REFUND_WHERE,
        { payment: { booking: { tripId, status: 'CANCELLED', cancelCause: { in: [...SUSPENSION_CAUSES] } } } },
      ],
    };
    const { requeued, alreadyDone, paymentIds } = await this.settlement.requeueFailedRefunds(where);

    // Traitement immédiat (par lot) ; ce qui dépasse le lot ou échoue de nouveau est repris par la tâche planifiée.
    let processed: { done: number; failed: number } | null = null;
    if (requeued > 0) {
      try {
        processed = await this.settlement.processRefunds(new Date(), 25, { paymentIds });
      } catch (e) {
        this.logger.error(`Reprise des remboursements du trajet ${tripId} : ${(e as Error).message}`);
      }
    }
    await this.audit.record(adminId, 'TRIP_REFUNDS_RETRIED', { type: 'Trip', id: tripId }, { requeued, alreadyDone, processed });
    return { requeued, alreadyDone };
  }
}
