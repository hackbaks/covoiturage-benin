import { ConflictException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BookingChangesService, SeatsChange, SeatsChangeOutcome, TopUpConsent } from '../bookings/booking-changes.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { Adjustment, planSeatChange } from './adjustments';
import { PaymentMethod } from './constants';
import { Amounts, computeAmounts } from './money';
import { PaymentProvider, isPending } from './provider';

type Db = Prisma.TransactionClient;
type PaymentRow = Prisma.PaymentGetPayload<object>;
const TOPUP_SCOPE = 'topup';
const KEY_PATTERN = /^[A-Za-z0-9_:.-]{8,128}$/;

export type ChargePlan = Extract<Adjustment, { kind: 'CHARGE' }>;

/** Ce qu'une clé d'idempotence de complément couvre : un seul complément, sur un seul paiement. */
interface TopUpRequest {
  paymentId: string;
  amountXof: number;
  targetPassengerPaysXof: number;
  reason: string;
}

export interface TopUpResult {
  chargedXof: number;
  replayed: boolean;
}

/**
 * Ajustements d'un paiement dont les fonds sont en séquestre (HELD) : changement de places, transfert vers une autre
 * réservation. Les montants du paiement suivent toujours le dernier état convenu ; le grand livre garde la trace de chaque
 * mouvement (paiement initial, complément, remboursement de la différence). Aucun prélèvement sans consentement explicite :
 * un complément exige une clé d'idempotence neuve, un moyen de paiement et un numéro fournis par le passager.
 */
@Injectable()
export class PaymentAdjustmentsService implements OnModuleInit {
  private readonly logger = new Logger(PaymentAdjustmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: PaymentProvider,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly changes: BookingChangesService,
  ) {}

  /** Branche le paiement sur le changement de places d'une réservation (spécification 8.5). */
  onModuleInit() {
    this.changes.registerSeatsChangedHandler((change) => this.handleSeatsChange(change));
  }

  // ------------------------------------------------------------ primitives

  /** Nouveaux montants du paiement (garde atomique sur l'état et le montant lus) et, au besoin, nouvelle réservation ou nouveau conducteur. */
  async applyAmounts(tx: Db, payment: PaymentRow, next: Amounts, extra: Prisma.PaymentUncheckedUpdateManyInput = {}) {
    const res = await tx.payment.updateMany({
      where: { id: payment.id, status: 'HELD', passengerPaysXof: payment.passengerPaysXof },
      data: {
        subtotalXof: next.subtotalXof,
        commissionXof: next.commissionXof,
        passengerPaysXof: next.passengerPaysXof,
        driverNetXof: next.driverNetXof,
        ...extra,
      },
    });
    if (res.count !== 1) throw new ConflictException('Ce paiement vient d’être modifié : réessayez');
  }

  /** Diminution : le paiement baisse et la différence est mise en file de remboursement (dans la transaction de l'appelant). */
  async reduce(tx: Db, payment: PaymentRow, plan: Extract<Adjustment, { kind: 'REFUND' }>, reason: string, extra: Prisma.PaymentUncheckedUpdateManyInput = {}) {
    await this.applyAmounts(tx, payment, plan.next, extra);
    await tx.refund.create({ data: { paymentId: payment.id, amountXof: plan.amountXof, reason } });
  }

  /**
   * Complément avec consentement : le prélèvement n'a lieu que si le passager a fourni clé neuve, moyen et numéro.
   * Rejouable : la même clé ne débite jamais deux fois. Les montants du paiement ne sont relevés qu'après le débit réussi.
   */
  async topUp(payment: PaymentRow, plan: ChargePlan, consent: TopUpConsent | undefined, reason: string): Promise<TopUpResult> {
    if (!consent) {
      throw new ConflictException({
        message: `Un complément de ${plan.amountXof} FCFA est nécessaire : confirmez-le avec votre moyen de paiement`,
        code: 'TOPUP_CONSENT_REQUIRED',
        amountXof: plan.amountXof,
      });
    }
    if (!KEY_PATTERN.test(consent.key) || consent.key === payment.idempotencyKey) {
      throw new ConflictException('Une nouvelle clé d’idempotence (8 à 128 caractères) est obligatoire pour le complément');
    }
    const request: TopUpRequest = { paymentId: payment.id, amountXof: plan.amountXof, targetPassengerPaysXof: plan.next.passengerPaysXof, reason };
    const replay = await this.findRecord(consent.key, payment.payerId, request);
    if (replay !== null) return { chargedXof: replay, replayed: true };

    const result = await this.charge(payment, plan.amountXof, consent);
    if (!result.ok) throw new ConflictException(`${result.reason} Rien n’a été débité.`);
    try {
      await this.prisma.$transaction(async (tx) => {
        await this.applyAmounts(tx, payment, plan.next);
        await tx.ledgerEntry.create({
          data: { paymentId: payment.id, userId: payment.payerId, type: 'PAYMENT', amountXof: plan.amountXof, metadata: { topUp: true, reason, providerRef: result.providerRef } },
        });
        await tx.idempotencyRecord.create({
          data: { scope: TOPUP_SCOPE, key: consent.key, userId: payment.payerId, response: { chargedXof: plan.amountXof, ...request } },
        });
      });
    } catch (e) {
      // Un appel simultané avec la même clé vient de terminer : même réponse, un seul débit.
      const done = await this.findRecord(consent.key, payment.payerId, request).catch(() => null);
      if (done !== null) return { chargedXof: done, replayed: true };
      await this.flagUnrecorded(payment, consent.key, plan.amountXof, result.providerRef, (e as Error).message);
      throw e;
    }
    await this.notifications.enqueue(payment.payerId, 'REPLACEMENT_TOPUP_DONE', { amountXof: plan.amountXof, paymentId: payment.id }, `topup-done:${payment.id}:${consent.key}`);
    return { chargedXof: plan.amountXof, replayed: false };
  }

  /**
   * Complément débité chez l'opérateur mais non enregistré (la transaction a échoué) : les places sont remises par l'appelant,
   * l'argent du passager est chez nous sans contrepartie. L'écart est consigné (ouvert) pour que la finance rembourse ; jamais silencieux.
   */
  private async flagUnrecorded(payment: PaymentRow, key: string, amountXof: number, providerRef: string, cause: string) {
    this.logger.error(`Complément débité mais non enregistré (paiement ${payment.id}) : ${cause}`);
    const fingerprint = `TOPUP_UNRECORDED:${payment.id}:${key}`;
    try {
      await this.prisma.reconciliationDiscrepancy.upsert({
        where: { fingerprint },
        update: {},
        create: {
          fingerprint, kind: 'TOPUP_UNRECORDED', paymentId: payment.id, providerRef, ledgerXof: 0, providerXof: amountXof,
          details: { note: 'Complément débité chez l’opérateur mais non enregistré : à rembourser au passager', idempotencyKey: `topup:${payment.id}:${key}`, cause },
        },
      });
    } catch (e) {
      this.logger.error(`Écart TOPUP_UNRECORDED non consigné (paiement ${payment.id}, ${amountXof} FCFA, ${providerRef}) : ${(e as Error).message}`);
    }
  }

  private async charge(payment: PaymentRow, amountXof: number, consent: TopUpConsent) {
    try {
      const result = await this.provider.charge({
        idempotencyKey: `topup:${payment.id}:${consent.key}`,
        amountXof,
        method: consent.method as PaymentMethod,
        phone: consent.phone,
        reference: payment.id,
      });
      if (isPending(result)) {
        // Le client n'a pas encore validé : le complément n'est PAS appliqué. Si l'opérateur débite plus tard, l'écart est
        // à traiter par la finance (appliquer ou rembourser) : il est consigné ici, jamais réglé en silence.
        const fingerprint = `TOPUP_UNCONFIRMED:${payment.id}:${consent.key}`;
        await this.prisma.reconciliationDiscrepancy.upsert({
          where: { fingerprint },
          update: {},
          create: { fingerprint, kind: 'TOPUP_UNCONFIRMED', paymentId: payment.id, providerRef: result.providerRef, ledgerXof: 0, providerXof: amountXof, details: { note: 'Complément de paiement en attente de validation chez l’opérateur', idempotencyKey: `topup:${payment.id}:${consent.key}` } },
        });
        return { ok: false as const, reason: 'Le complément n’est pas encore confirmé par l’opérateur. Ne réessayez pas tout de suite : notre équipe vérifie.' };
      }
      return result;
    } catch (e) {
      this.logger.warn(`Complément ${payment.id} : ${(e as Error).message}`);
      return { ok: false as const, reason: 'Le service de paiement ne répond pas.' };
    }
  }

  /**
   * Rejeu d'une clé de complément. Une clé n'est valable que pour UN complément précis (paiement, montant, cible, motif) :
   * elle ne donne jamais droit à un nouvel avantage sans débit. La réponse n'est rejouée que si le paiement a bien atteint
   * le montant cible ; sinon (autre paiement, autre changement, enregistrement ancien) : 409.
   */
  private async findRecord(key: string, userId: string, request: TopUpRequest): Promise<number | null> {
    const record = await this.prisma.idempotencyRecord.findUnique({ where: { scope_key: { scope: TOPUP_SCOPE, key } } });
    if (!record) return null;
    if (record.userId !== userId) throw new ConflictException('Clé d’idempotence déjà utilisée');
    const saved = record.response as Partial<TopUpRequest> & { chargedXof?: number };
    const same =
      saved.paymentId === request.paymentId && saved.amountXof === request.amountXof &&
      saved.targetPassengerPaysXof === request.targetPassengerPaysXof && saved.reason === request.reason;
    if (!same) throw new ConflictException('Cette clé d’idempotence a déjà servi pour un autre complément : utilisez une clé neuve');
    const current = await this.prisma.payment.findUnique({ where: { id: request.paymentId }, select: { passengerPaysXof: true } });
    if (!current || current.passengerPaysXof < request.targetPassengerPaysXof) {
      throw new ConflictException('Le complément n’a pas été appliqué à ce paiement : utilisez une clé neuve');
    }
    return saved.chargedXof ?? request.amountXof;
  }

  // ------------------------------------------------------ changement de places

  /** Augmentation : complément avec consentement. Diminution : remboursement proportionnel. Commission recalculée par `computeAmounts`. */
  async handleSeatsChange(change: SeatsChange): Promise<SeatsChangeOutcome> {
    if (!change.paymentId) return { handled: false };
    const payment = await this.prisma.payment.findUnique({ where: { id: change.paymentId } });
    if (!payment) return { handled: false };
    if (payment.status === 'DISPUTED') throw new ConflictException('Ce paiement est en litige : la réservation ne peut pas être modifiée');
    if (payment.status !== 'HELD') throw new ConflictException('Le paiement n’est pas encore confirmé : réessayez dans un instant');

    const target = computeAmounts(change.fareXof ?? 0, change.toSeats, await this.settings.commission());
    const plan = planSeatChange(payment, target, change.fromSeats, change.toSeats);
    const reason = `SEATS_CHANGED:${change.fromSeats}->${change.toSeats}`;

    if (plan.kind === 'CHARGE') {
      const done = await this.topUp(payment, plan, change.consent, reason);
      return { handled: true, detail: { chargedXof: done.chargedXof } };
    }
    if (plan.kind === 'REFUND') {
      await this.prisma.$transaction((tx) => this.reduce(tx, payment, plan, reason));
      return { handled: true, detail: { refundXof: plan.amountXof } };
    }
    return { handled: false };
  }
}
