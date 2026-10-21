import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { TopUpConsent } from "../bookings/booking-changes.service";
import { NotificationsService } from "../notifications/notifications.service";
import { Amounts, computeAmounts } from "../payments/money";
import { PaymentAdjustmentsService } from "../payments/payment-adjustments.service";
import { queueRefund } from "../payments/settlement-ops";
import { PrismaService } from "../prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { planTransfer } from "./replacement.rules";

const UTC_NOW = Prisma.sql`(now() AT TIME ZONE 'UTC')`;
type PaymentRow = Prisma.PaymentGetPayload<object>;

export interface TransferResult {
  transferred: true;
  bookingId: string;
  paymentAction:
    | "NONE"
    | "MOVED"
    | "MOVED_WITH_REFUND"
    | "MOVED_WITH_TOPUP"
    | "REFUNDED_ALL";
  refundXof: number;
  chargedXof: number;
}

const amountsOf = (p: PaymentRow): Amounts => ({
  subtotalXof: p.subtotalXof,
  commissionXof: p.commissionXof,
  passengerPaysXof: p.passengerPaysXof,
  driverNetXof: p.driverNetXof,
});

/**
 * Transfert d'une réservation annulée vers un trajet de remplacement. Tout est atomique : verrou du dossier, places du
 * nouveau trajet (même garde SQL que l'acceptation), nouvelle réservation acceptée, paiement déplacé. Aucun prélèvement
 * sans consentement : un trajet plus cher exige que le passager fournisse clé neuve, moyen et numéro.
 */
@Injectable()
export class ReplacementTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly adjustments: PaymentAdjustmentsService,
    private readonly notifications: NotificationsService,
  ) {}

  async transfer(
    userId: string,
    bookingId: string,
    offerId: string,
    consent?: TopUpConsent,
    now = new Date(),
  ): Promise<TransferResult> {
    const old = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { trip: { select: { driverId: true, currencyCode: true } }, replacementCase: true },
    });
    if (!old || old.passengerId !== userId || !old.replacementCase)
      throw new NotFoundException(
        "Aucune recherche de remplacement pour cette réservation",
      );
    if (old.replacementCase.status !== "OFFERED")
      throw new ConflictException(
        "Aucune proposition n’est ouverte pour cette réservation",
      );
    const offer = await this.prisma.replacementOffer.findUnique({
      where: { id: offerId },
    });
    if (!offer || offer.bookingId !== bookingId)
      throw new NotFoundException("Proposition introuvable");
    if (offer.status !== "OFFERED" || offer.expiresAt <= now)
      throw new ConflictException(
        "Cette proposition a expiré ou n’est plus disponible",
      );

    const trip = await this.prisma.trip.findUnique({
      where: { id: offer.tripId },
    });
    if (!trip || trip.status !== "SCHEDULED" || trip.departureAt <= now)
      throw new ConflictException("Ce trajet n’est plus disponible");
    if (trip.driverId === userId)
      throw new ConflictException(
        "Vous ne pouvez pas réserver votre propre trajet",
      );
    // Un paiement ne change jamais de devise : pas de transfert vers un trajet facturé dans une autre monnaie.
    if (trip.currencyCode !== old.trip.currencyCode)
      throw new ConflictException("Ce trajet est facturé dans une autre devise : réservez-le normalement");
    const blocked = await this.prisma.block.count({
      where: {
        OR: [
          { blockerId: userId, blockedId: trip.driverId },
          { blockerId: trip.driverId, blockedId: userId },
        ],
      },
    });
    if (blocked) throw new NotFoundException("Ce trajet n’est plus disponible");

    let payment = await this.prisma.payment.findFirst({
      where: { bookingId, status: { in: ["HELD", "DISPUTED"] } },
    });
    if (payment?.status === "DISPUTED")
      throw new ConflictException(
        "Votre paiement est en litige : le transfert est impossible tant que le dossier n’est pas résolu",
      );
    const needsPayment =
      (trip.fareXof ?? 0) * old.seats > 0 &&
      (await this.settings.paymentsEnabled(trip.countryId));
    // Le passager n'a pas accepté de nouvelles conditions : le nouveau trajet est facturé selon les règles
    // figées par sa réservation d'origine, et la nouvelle réservation les reprend.
    const [commissionV, cancellationV] = await Promise.all([
      this.settings.commissionForBooking(bookingId),
      this.settings.cancellationForBooking(bookingId),
    ]);
    const frozen = {
      commissionVersionId: commissionV.id || null,
      cancellationVersionId: cancellationV.id || null,
      bookingModeSnapshot: trip.bookingMode,
    };
    const target = needsPayment
      ? computeAmounts(trip.fareXof ?? 0, old.seats, commissionV.policy)
      : null;
    const plan = planTransfer(payment ? amountsOf(payment) : null, target);
    if (plan.kind === "NOT_ALLOWED") throw new ConflictException(plan.reason);

    let chargedXof = 0;
    if (plan.kind === "MOVE" && plan.adjustment.kind === "CHARGE") {
      // Complément : débité seulement avec le consentement explicite du passager, avant toute réservation du nouveau trajet.
      chargedXof = (
        await this.adjustments.topUp(
          payment!,
          plan.adjustment,
          consent,
          `REPLACEMENT:${bookingId}`,
        )
      ).chargedXof;
      payment = await this.prisma.payment.findUniqueOrThrow({
        where: { id: payment!.id },
      });
    }

    const result = await this.prisma.$transaction(async (tx) =>
      this.apply(tx, { old, offerId, trip, payment, target, now, userId, frozen }),
    );
    await this.announce(
      old.trip.driverId,
      trip.driverId,
      userId,
      bookingId,
      result.bookingId,
    );
    return {
      transferred: true,
      bookingId: result.bookingId,
      paymentAction: result.paymentAction,
      refundXof: result.refundXof,
      chargedXof,
    };
  }

  private async apply(
    tx: Prisma.TransactionClient,
    c: {
      old: {
        id: string;
        seats: number;
        pickupLabel: string | null;
        dropoffLabel: string | null;
        replacementCase: { id: string } | null;
      };
      offerId: string;
      trip: { id: string; driverId: string };
      payment: PaymentRow | null;
      target: Amounts | null;
      now: Date;
      userId: string;
      frozen: { commissionVersionId: string | null; cancellationVersionId: string | null; bookingModeSnapshot: "AUTOMATIC" | "MANUAL" };
    },
  ) {
    // 1. Verrou : un seul transfert (ou remboursement) peut clore ce dossier.
    const claimed = await tx.replacementCase.updateMany({
      where: { id: c.old.replacementCase!.id, status: "OFFERED" },
      data: {
        status: "TRANSFERRED",
        outcome: "TRANSFERRED",
        resolvedAt: c.now,
      },
    });
    if (claimed.count !== 1)
      throw new ConflictException("Ce dossier vient d’être traité : réessayez");
    const offer = await tx.replacementOffer.updateMany({
      where: { id: c.offerId, status: "OFFERED", expiresAt: { gt: c.now } },
      data: { status: "ACCEPTED", decidedAt: c.now },
    });
    if (offer.count !== 1)
      throw new ConflictException(
        "Cette proposition a expiré ou n’est plus disponible",
      );
    await tx.replacementOffer.updateMany({
      where: { bookingId: c.old.id, status: "OFFERED" },
      data: { status: "EXPIRED", decidedAt: c.now },
    });

    // 2. Places du nouveau trajet : même garde atomique que l'acceptation par le conducteur.
    const seats = await tx.$executeRaw(Prisma.sql`
      UPDATE "Trip" SET "seatsAvailable" = "seatsAvailable" - ${c.old.seats}, "updatedAt" = now()
      WHERE id = ${c.trip.id} AND status = 'SCHEDULED' AND "seatsAvailable" >= ${c.old.seats} AND "departureAt" > ${UTC_NOW}`);
    if (seats !== 1)
      throw new ConflictException("Plus assez de places sur ce trajet");

    // 3. Nouvelle réservation, directement acceptée (le passager a déjà payé, le conducteur reçoit un passager confirmé).
    const booking = await this.newBooking(tx, c);
    await tx.bookingEvent.createMany({
      data: [
        { bookingId: booking.id, type: "TRANSFERRED_IN", actorId: c.userId },
        { bookingId: c.old.id, type: "TRANSFERRED_OUT", actorId: c.userId },
      ],
    });
    await tx.replacementCase.update({
      where: { id: c.old.replacementCase!.id },
      data: { newBookingId: booking.id },
    });

    // 4. Paiement : déplacé vers la nouvelle réservation, avec remboursement de la différence si le trajet coûte moins.
    const money = await this.movePayment(tx, c, booking.id);
    return { bookingId: booking.id, ...money };
  }

  private async newBooking(
    tx: Prisma.TransactionClient,
    c: {
      old: {
        seats: number;
        pickupLabel: string | null;
        dropoffLabel: string | null;
      };
      trip: { id: string };
      userId: string;
      now: Date;
      frozen: { commissionVersionId: string | null; cancellationVersionId: string | null; bookingModeSnapshot: "AUTOMATIC" | "MANUAL" };
    },
  ) {
    const data = {
      ...c.frozen,
      seats: c.old.seats,
      status: "ACCEPTED" as const,
      pickupLabel: c.old.pickupLabel,
      dropoffLabel: c.old.dropoffLabel,
      decidedAt: c.now,
      expiresAt: null,
      cancelledBy: null,
      cancelCause: null,
    };
    const existing = await tx.booking.findUnique({
      where: {
        tripId_passengerId: { tripId: c.trip.id, passengerId: c.userId },
      },
    });
    if (!existing)
      return tx.booking.create({
        data: { ...data, tripId: c.trip.id, passengerId: c.userId },
      });
    if (!["CANCELLED", "EXPIRED", "REJECTED"].includes(existing.status))
      throw new ConflictException(
        "Vous avez déjà une réservation sur ce trajet",
      );
    const res = await tx.booking.updateMany({
      where: { id: existing.id, status: existing.status },
      data,
    });
    if (res.count !== 1)
      throw new ConflictException(
        "Une réservation vient d’être créée sur ce trajet",
      );
    return tx.booking.findUniqueOrThrow({ where: { id: existing.id } });
  }

  private async movePayment(
    tx: Prisma.TransactionClient,
    c: {
      payment: PaymentRow | null;
      target: Amounts | null;
      trip: { driverId: string };
      now: Date;
    },
    newBookingId: string,
  ): Promise<{
    paymentAction: TransferResult["paymentAction"];
    refundXof: number;
  }> {
    if (!c.payment) return { paymentAction: "NONE", refundXof: 0 };
    if (!c.target) {
      // Le trajet de remplacement est gratuit : tout ce qui a été payé est rendu.
      const queued = await queueRefund(
        tx,
        {
          paymentId: c.payment.id,
          amountXof: c.payment.passengerPaysXof - c.payment.refundedXof,
          reason: "REPLACEMENT_FREE_TRIP",
        },
        { now: c.now },
      );
      if (!queued)
        throw new ConflictException(
          "Ce paiement vient d’être modifié : réessayez",
        );
      return { paymentAction: "REFUNDED_ALL", refundXof: queued.refundXof };
    }
    const move = { bookingId: newBookingId, driverId: c.trip.driverId };
    const plan = planTransfer(amountsOf(c.payment), c.target);
    if (plan.kind !== "MOVE")
      throw new ConflictException("Paiement incohérent : réessayez");
    if (plan.adjustment.kind === "REFUND") {
      await this.adjustments.reduce(
        tx,
        c.payment,
        plan.adjustment,
        "REPLACEMENT_DIFF",
        move,
      );
      return {
        paymentAction: "MOVED_WITH_REFUND",
        refundXof: plan.adjustment.amountXof,
      };
    }
    await this.adjustments.applyAmounts(tx, c.payment, c.target, move);
    return { paymentAction: "MOVED", refundXof: 0 };
  }

  private async announce(
    oldDriverId: string,
    newDriverId: string,
    passengerId: string,
    oldBookingId: string,
    newBookingId: string,
  ) {
    await Promise.all([
      this.notifications.enqueue(
        passengerId,
        "REPLACEMENT_TRANSFERRED",
        { bookingId: newBookingId },
        `replacement-transferred:${oldBookingId}:passenger`,
      ),
      this.notifications.enqueue(
        newDriverId,
        "BOOKING_TRANSFERRED_IN",
        { bookingId: newBookingId },
        `replacement-in:${newBookingId}`,
      ),
      this.notifications.enqueue(
        oldDriverId,
        "BOOKING_TRANSFERRED_OUT",
        { bookingId: oldBookingId },
        `replacement-out:${oldBookingId}`,
      ),
    ]);
  }
}
