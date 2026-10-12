import { AbuseService } from '../src/abuse/abuse.service';
import { AdminInsightsService } from '../src/admin/admin-insights.service';
import { AdminModerationService } from '../src/admin/admin-moderation.service';
import { AdminSettingsService } from '../src/admin/admin-settings.service';
import { AdminUsersService } from '../src/admin/admin-users.service';
import { AuditService } from '../src/admin/audit.service';
import { BookingJobs } from '../src/bookings/bookings.jobs';
import { BookingsService } from '../src/bookings/bookings.service';
import { MapsService } from '../src/maps/maps.service';
import { StubMapsProvider } from '../src/maps/stub.provider';
import { AlertsService } from '../src/matching/alerts.service';
import { MatchingService } from '../src/matching/matching.service';
import { MessagingService } from '../src/messaging/messaging.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PushProvider } from '../src/notifications/push.provider';
import { PrismaService } from '../src/prisma/prisma.service';
import { ReviewsService } from '../src/reviews/reviews.service';
import { BlocksService } from '../src/safety/blocks.service';
import { EmergencyService } from '../src/safety/emergency.service';
import { ReportsService } from '../src/safety/reports.service';
import { ShareService } from '../src/safety/share.service';
import { SettingsService } from '../src/settings/settings.service';
import { SmsProvider } from '../src/sms/sms.provider';
import { RecurringTripsService } from '../src/trips/recurring-trips.service';
import { TripsService } from '../src/trips/trips.service';

export const COTONOU = { lat: 6.3703, lng: 2.3912 };
export const PORTO_NOVO = { lat: 6.4969, lng: 2.6289 };

/** Services réels branchés sur la vraie base ; seuls l'envoi push et SMS sont simulés et espionnés. */
export function buildServices() {
  const prisma = new PrismaService();
  const pushed: { tokens: string[]; title: string; body: string }[] = [];
  const texts: { phone: string; message: string }[] = [];
  const control = { failPush: false };
  const push = {
    send: async (tokens: string[], title: string, body: string) => {
      if (control.failPush) throw new Error('panne simulée');
      pushed.push({ tokens, title, body });
      return { delivered: tokens.length, invalidTokens: [] as string[] };
    },
  } as PushProvider;
  const sms = {
    send: async (phone: string, message: string) => void texts.push({ phone, message }),
  } as SmsProvider;
  const settingsValues: Record<string, unknown> = { PUBLIC_BASE_URL: 'http://localhost:3000', ADMIN_SESSION_MAX_HOURS: 12, DOCUMENT_EXPIRY_WARNING_DAYS: 30 };
  const config: any = { get: (key: string) => settingsValues[key] ?? true };

  const settings = new SettingsService(prisma);
  const maps = new MapsService(new StubMapsProvider());
  const notifications = new NotificationsService(prisma, push, sms, config);
  const trips = new TripsService(prisma, maps, settings);
  const recurring = new RecurringTripsService(prisma, maps, settings, trips);
  const matching = new MatchingService(prisma);
  const bookings = new BookingsService(prisma, notifications, settings);
  const jobs = new BookingJobs(prisma, notifications, config);
  const messaging = new MessagingService(prisma, notifications);
  const reviews = new ReviewsService(prisma, new AuditService(prisma));
  const alerts = new AlertsService(prisma, matching, notifications, config);
  const audit = new AuditService(prisma);
  const reports = new ReportsService(prisma);
  const blocks = new BlocksService(prisma, notifications);
  const emergency = new EmergencyService(prisma, notifications, settings, audit);
  const shares = new ShareService(prisma, config);
  const abuse = new AbuseService(prisma, settings, config);
  const adminUsers = new AdminUsersService(prisma, audit, trips, bookings);
  const adminModeration = new AdminModerationService(prisma, audit, adminUsers);
  const adminInsights = new AdminInsightsService(prisma, audit, trips);
  const adminSettings = new AdminSettingsService(prisma, settings, audit);

  return {
    prisma, control, pushed, texts, settings, maps, notifications, trips, recurring, matching, bookings, jobs, messaging, reviews, alerts,
    audit, reports, blocks, emergency, shares, abuse, adminUsers, adminModeration, adminInsights, adminSettings,
  };
}

export type Services = ReturnType<typeof buildServices>;

/** Crée des utilisateurs de test et nettoie TOUT ce qui les concerne à la fin. */
export class Fixture {
  readonly userIds: string[] = [];
  private readonly tag = (Date.now() % 1e7).toString().padStart(7, '0');
  private n = 0;

  constructor(readonly s: Services) {}

  async user(opts: { driver?: boolean; token?: boolean; sms?: boolean } = {}) {
    const i = ++this.n;
    const user = await this.s.prisma.user.create({
      data: { phone: `+22988${this.tag}${i}`, firstName: `U${i}`, preferences: { create: { allowSms: opts.sms ?? true } } },
    });
    this.userIds.push(user.id);
    if (opts.token) await this.s.prisma.deviceToken.create({ data: { userId: user.id, token: `tok-${user.id}`, platform: 'android' } });
    let vehicleId: string | undefined;
    if (opts.driver) {
      await this.s.prisma.driver.create({ data: { userId: user.id, verificationStatus: 'VERIFIED' } });
      const future = new Date(Date.now() + 365 * 86_400_000);
      await this.s.prisma.driverDocument.createMany({
        data: [
          { driverId: user.id, type: 'ID_CARD', storageKey: `t/${user.id}/1`, expiresAt: future, status: 'VERIFIED' },
          { driverId: user.id, type: 'DRIVING_LICENSE', storageKey: `t/${user.id}/2`, expiresAt: future, status: 'VERIFIED' },
        ],
      });
      vehicleId = (
        await this.s.prisma.vehicle.create({
          data: { driverId: user.id, plate: `Z${this.tag}${i}`, brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 4 },
        })
      ).id;
    }
    return { id: user.id, vehicleId: vehicleId! };
  }

  /** Utilisateur doté d'un rôle d'administration. */
  async admin(role: 'SUPER_ADMIN' | 'SUPPORT' | 'VERIFICATION' | 'MODERATION' | 'FINANCE') {
    const u = await this.user();
    await this.s.prisma.adminRole.create({ data: { userId: u.id, role } });
    return u;
  }

  /** Trajet Cotonou → Porto-Novo dans `hours` heures. */
  async trip(driver: { id: string; vehicleId: string }, seats = 3, hours = 3) {
    return this.s.trips.create(driver.id, {
      originLabel: 'Cotonou',
      destinationLabel: 'Porto-Novo',
      origin: COTONOU,
      destination: PORTO_NOVO,
      departureAt: new Date(Date.now() + hours * 3_600_000),
      seats,
      vehicleId: driver.vehicleId,
      preexistingDeclared: true,
    });
  }

  async cleanup() {
    const p = this.s.prisma;
    const ids = this.userIds;
    const trips = (await p.trip.findMany({ where: { driverId: { in: ids } }, select: { id: true } })).map((t) => t.id);
    const bookings = (await p.booking.findMany({ where: { OR: [{ tripId: { in: trips } }, { passengerId: { in: ids } }] }, select: { id: true } })).map((b) => b.id);
    await p.report.deleteMany({ where: { OR: [{ authorId: { in: ids } }, { targetId: { in: ids } }] } });
    await p.emergencyEvent.deleteMany({ where: { userId: { in: ids } } });
    await p.abuseFlag.deleteMany({ where: { userId: { in: ids } } });
    await p.searchEvent.deleteMany({ where: { userId: { in: ids } } });
    await p.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } });
    await p.review.deleteMany({ where: { bookingId: { in: bookings } } });
    await p.message.deleteMany({ where: { bookingId: { in: bookings } } });
    await p.bookingEvent.deleteMany({ where: { bookingId: { in: bookings } } });
    await p.booking.deleteMany({ where: { id: { in: bookings } } });
    await p.trip.deleteMany({ where: { id: { in: trips } } });
    await p.recurringTrip.deleteMany({ where: { driverId: { in: ids } } });
    await p.notification.deleteMany({ where: { userId: { in: ids } } });
    await p.savedSearch.deleteMany({ where: { userId: { in: ids } } });
    await p.block.deleteMany({ where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] } });
    await p.deviceToken.deleteMany({ where: { userId: { in: ids } } });
    await p.authSession.deleteMany({ where: { userId: { in: ids } } });
    await p.vehicle.deleteMany({ where: { driverId: { in: ids } } });
    await p.driverDocument.deleteMany({ where: { driverId: { in: ids } } });
    await p.driver.deleteMany({ where: { userId: { in: ids } } });
    await p.adminRole.deleteMany({ where: { userId: { in: ids } } });
    await p.userPreference.deleteMany({ where: { userId: { in: ids } } });
    await p.user.deleteMany({ where: { id: { in: ids } } });
  }
}
