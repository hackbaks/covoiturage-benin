import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Export des données personnelles d'un utilisateur (droit d'accès), au format JSON lisible.
 *
 * Ce qui est inclus : le profil, les préférences, les acceptations de textes, les réservations et trajets de la personne, ses
 * messages envoyés, les évaluations qu'elle a données et reçues, ses paiements (montants, jamais de numéro en clair), ses
 * notifications, signalements faits, recherches enregistrées. Ce qui n'est JAMAIS inclus : jetons, hachages, valeurs des jetons
 * d'appareil, clés de stockage des pièces d'identité (seule leur existence est indiquée), données des autres personnes (numéros de
 * téléphone des autres participants, messages reçus d'autrui).
 */
@Injectable()
export class DataExportService {
  constructor(private readonly prisma: PrismaService) {}

  async export(userId: string) {
    const [user, bookings, trips, messages, reviewsGiven, reviewsReceived, payments, notifications, reports, searches, devices, identity] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true, phone: true, firstName: true, lastName: true, email: true, district: true, status: true, consentAt: true,
          identityStatus: true, identityVerifiedAt: true, createdAt: true,
          preferences: { select: { allowPush: true, allowSms: true, allowEmail: true, autoAccept: true, mutedTypes: true, quietStartHour: true, quietEndHour: true } },
          legalAcceptances: { select: { document: true, version: true, acceptedAt: true }, orderBy: { acceptedAt: 'asc' } },
          driver: { select: { verificationStatus: true, verifiedAt: true, suspended: true, createdAt: true, vehicles: { select: { id: true, createdAt: true } } } },
        },
      }),
      this.prisma.booking.findMany({
        where: { passengerId: userId },
        select: { id: true, tripId: true, seats: true, status: true, pickupLabel: true, dropoffLabel: true, createdAt: true, decidedAt: true, completedAt: true, cancelledBy: true, trip: { select: { originLabel: true, destinationLabel: true, departureAt: true } } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.trip.findMany({
        where: { driverId: userId },
        select: { id: true, originLabel: true, destinationLabel: true, departureAt: true, seatsTotal: true, fareXof: true, status: true, notes: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.message.findMany({ where: { senderId: userId }, select: { id: true, bookingId: true, body: true, createdAt: true }, orderBy: { createdAt: 'asc' } }),
      this.prisma.review.findMany({ where: { authorId: userId }, select: { id: true, bookingId: true, rating: true, comment: true, createdAt: true }, orderBy: { createdAt: 'asc' } }),
      this.prisma.review.findMany({ where: { targetId: userId, moderated: false }, select: { id: true, bookingId: true, rating: true, comment: true, createdAt: true }, orderBy: { createdAt: 'asc' } }),
      this.prisma.payment.findMany({
        where: { payerId: userId },
        select: { id: true, bookingId: true, passengerPaysXof: true, commissionXof: true, status: true, method: true, payerPhoneMasked: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.notification.findMany({ where: { userId }, select: { id: true, channel: true, type: true, status: true, readAt: true, createdAt: true }, orderBy: { createdAt: 'asc' }, take: 1000 }),
      this.prisma.report.findMany({ where: { authorId: userId }, select: { id: true, reason: true, details: true, severity: true, status: true, createdAt: true }, orderBy: { createdAt: 'asc' } }),
      this.prisma.savedSearch.findMany({ where: { userId }, select: { id: true, name: true, criteria: true, active: true, createdAt: true } }),
      this.prisma.deviceToken.count({ where: { userId } }),
      this.prisma.identityVerification.count({ where: { userId } }),
    ]);

    await this.prisma.auditLog.create({ data: { actorId: userId, action: 'DATA_EXPORTED', targetType: 'User', targetId: userId } });

    return {
      format: 'covoiturage-export-1',
      generatedAt: new Date().toISOString(),
      notice: 'Export de vos données personnelles. Les données des autres participants, vos jetons de connexion et vos pièces d\'identité (fichiers) n\'y figurent pas.',
      profile: user,
      bookingsAsPassenger: bookings,
      tripsAsDriver: trips,
      messagesSent: messages,
      reviewsGiven,
      reviewsReceived,
      payments,
      notifications,
      reportsFiled: reports,
      savedSearches: searches,
      registeredDevices: devices,
      identityChecks: identity,
    };
  }
}
