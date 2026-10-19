import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../admin/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { EmergencyDto } from './safety.dto';

@Injectable()
export class EmergencyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Alerte d'urgence : enregistre l'événement avec la position, prévient l'équipe d'astreinte
   * (push, SMS de secours) et renvoie les numéros des secours.
   *
   * L'application ne promet PAS une intervention : le message renvoyé invite l'utilisateur à appeler
   * lui-même les secours. Le fonctionnement dépend du réseau et de la disponibilité de l'équipe.
   */
  async trigger(userId: string, dto: EmergencyDto, now = new Date()) {
    if (dto.tripId) await this.assertInvolved(userId, dto.tripId);

    // Un déclenchement répété (double appui) ne multiplie pas les alertes.
    const recent = await this.prisma.emergencyEvent.findFirst({
      where: { userId, handled: false, createdAt: { gte: new Date(now.getTime() - 2 * 60_000) } },
      select: { id: true },
    });
    let eventId = recent?.id;

    // Plafond horaire par utilisateur : au-delà, rien de nouveau n'est enregistré ni notifié (les alertes déjà ouvertes suffisent).
    if (!eventId) {
      const perHour = await this.settings.maxEmergenciesPerHour();
      const lastHour = await this.prisma.emergencyEvent.count({ where: { userId, createdAt: { gte: new Date(now.getTime() - 3_600_000) } } });
      if (lastHour >= perHour) return this.response(undefined);
    }

    if (!eventId) {
      eventId = randomUUID();
      const hasPosition = typeof dto.lat === 'number' && typeof dto.lng === 'number';
      await this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO "EmergencyEvent" ("id","userId","tripId","position","note","handled")
        VALUES (${eventId}, ${userId}, ${dto.tripId ?? null},
                ${hasPosition ? Prisma.sql`ST_SetSRID(ST_MakePoint(${dto.lng}::float8, ${dto.lat}::float8), 4326)::geography` : Prisma.sql`NULL`},
                ${dto.note ?? null}, false)`);
      await this.audit.record(userId, 'EMERGENCY_TRIGGERED', { type: 'EmergencyEvent', id: eventId });

      const staff = await this.prisma.adminRole.findMany({
        where: { role: { in: ['SUPER_ADMIN', 'SUPPORT', 'MODERATION'] } },
        select: { userId: true },
      });
      await Promise.all(
        staff.map((s) => this.notifications.enqueue(s.userId, 'EMERGENCY_ALERT', { eventId, tripId: dto.tripId ?? null }, `emergency:${eventId}:${s.userId}`)),
      );
    }

    return this.response(eventId);
  }

  private async response(eventId: string | undefined) {
    return {
      eventId,
      numbers: await this.settings.emergencyNumbers(),
      message: "Notre équipe a été prévenue, mais elle ne peut pas intervenir sur place. En cas de danger immédiat, appelez vous-même les secours.",
    };
  }

  private async assertInvolved(userId: string, tripId: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { driverId: true } });
    if (!trip) throw new NotFoundException();
    if (trip.driverId === userId) return;
    const booking = await this.prisma.booking.count({ where: { tripId, passengerId: userId, status: 'ACCEPTED' } });
    if (!booking) throw new NotFoundException();
  }
}
