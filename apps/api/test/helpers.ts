import { AbuseService } from '../src/abuse/abuse.service';
import { AdminInsightsService } from '../src/admin/admin-insights.service';
import { AdminModerationService } from '../src/admin/admin-moderation.service';
import { AdminSettingsService } from '../src/admin/admin-settings.service';
import { AdminUsersService } from '../src/admin/admin-users.service';
import { AuditService } from '../src/admin/audit.service';
import { BookingChangesService } from '../src/bookings/booking-changes.service';
import { BookingJobs } from '../src/bookings/bookings.jobs';
import { BookingsService } from '../src/bookings/bookings.service';
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { CountriesService } from '../src/countries/countries.service';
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
import { IncidentAccessService } from '../src/safety/incident-access.service';
import { IncidentsAdminService } from '../src/safety/incidents-admin.service';
import { IncidentsService } from '../src/safety/incidents.service';
import { EmergencyService } from '../src/safety/emergency.service';
import { ReportsService } from '../src/safety/reports.service';
import { ShareService } from '../src/safety/share.service';
import { IdentityService } from '../src/identity/identity.service';
import { PaymentAdjustmentsService } from '../src/payments/payment-adjustments.service';
import { PaymentsService } from '../src/payments/payments.service';
import { SettlementService } from '../src/payments/settlement.service';
import { StubPaymentProvider } from '../src/payments/stub.provider';
import { ReplacementTransferService } from '../src/replacement/replacement-transfer.service';
import { ReplacementService } from '../src/replacement/replacement.service';
import { TransactionsService } from '../src/payments/transactions.service';
import { SettingsService } from '../src/settings/settings.service';
import { AdminVehiclesService } from '../src/vehicles/admin-vehicles.service';
import { VehiclesService } from '../src/vehicles/vehicles.service';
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
  // Stockage simulé : un fichier "existe" une fois ajouté à `files` ; les suppressions sont consignées dans `removed`.
  const files = new Set<string>();
  const removed: string[] = [];
  const storage: any = {
    createUpload: async () => ({ url: 'http://storage.test', fields: {}, expiresInSeconds: 300 }),
    headValidated: async (key: string) => files.has(key),
    delete: async (key: string) => void removed.push(key),
    downloadUrl: async (key: string, ttl = 120) => `signed:${ttl}:${key}`,
  };
  const countries = new CountriesService(prisma, settings, new AuditService(prisma));
  const trips = new TripsService(prisma, maps, settings, countries, storage);
  const recurring = new RecurringTripsService(prisma, maps, settings, trips, countries);
  const matching = new MatchingService(prisma, storage);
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
  const identity = new IdentityService(prisma, storage, audit, settings);
  const vehicles = new VehiclesService(prisma, storage, audit);
  const adminVehicles = new AdminVehiclesService(prisma, storage, audit, settings);
  // Paiements : fournisseur simulé et déterministe (numéro finissant par 0000 refusé).
  const provider = new StubPaymentProvider();
  const payments = new PaymentsService(prisma, provider, settings, notifications, bookings, audit);
  const settlement = new SettlementService(prisma, provider, notifications);
  const transactions = new TransactionsService(prisma, audit);
  // Le changement de places est relié au paiement, comme dans l'application.
  const changes = new BookingChangesService(prisma, notifications, settings);
  const adjustments = new PaymentAdjustmentsService(prisma, provider, settings, notifications, changes);
  adjustments.onModuleInit();
  const replacement = new ReplacementService(prisma, matching, trips, settings, notifications, config);
  const replacementTransfer = new ReplacementTransferService(prisma, settings, adjustments, notifications);
  const incidentAccess = new IncidentAccessService(prisma, config);
  const incidents = new IncidentsService(prisma, storage, notifications, payments, audit, incidentAccess);
  const incidentsAdmin = new IncidentsAdminService(prisma, incidents, incidentAccess, payments, adminUsers, notifications, audit);

  return {
    prisma, control, pushed, texts, settings, maps, countries, notifications, trips, recurring, matching, bookings, jobs, messaging, reviews, alerts,
    audit, reports, blocks, emergency, shares, abuse, adminUsers, adminModeration, adminInsights, adminSettings,
    files, removed, storage, identity, vehicles, adminVehicles, provider, payments, settlement, transactions, changes, adjustments, incidents, incidentsAdmin, replacement, replacementTransfer,
  };
}

export type Services = ReturnType<typeof buildServices>;

/** Crée des utilisateurs de test et nettoie TOUT ce qui les concerne à la fin. */
export class Fixture {
  readonly userIds: string[] = [];
  private readonly tag = (Date.now() % 1e7).toString().padStart(7, '0');
  private n = 0;

  constructor(readonly s: Services) {}

  async user(opts: { driver?: boolean; token?: boolean; sms?: boolean; vehicleDocuments?: boolean } = {}) {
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
      // Carte grise et assurance vérifiées : exigées pour publier avec ce véhicule (`vehicleDocuments: false` pour tester le blocage).
      if (opts.vehicleDocuments !== false) await this.vehicleDocuments(user.id, vehicleId);
    }
    return { id: user.id, vehicleId: vehicleId! };
  }

  /** Carte grise et assurance vérifiées d'un véhicule : de quoi publier avec lui. */
  async vehicleDocuments(driverId: string, vehicleId: string) {
    const future = new Date(Date.now() + 365 * 86_400_000);
    await this.s.prisma.driverDocument.createMany({
      data: [
        { driverId, vehicleId, type: 'VEHICLE_REGISTRATION', storageKey: `t/${driverId}/${vehicleId}/reg`, expiresAt: null, status: 'VERIFIED' },
        { driverId, vehicleId, type: 'INSURANCE', storageKey: `t/${driverId}/${vehicleId}/ins`, expiresAt: future, status: 'VERIFIED' },
      ],
    });
  }

  /** Utilisateur doté d'un rôle d'administration. */
  async admin(role: 'SUPER_ADMIN' | 'SUPPORT' | 'VERIFICATION' | 'MODERATION' | 'FINANCE') {
    const u = await this.user();
    await this.s.prisma.adminRole.create({ data: { userId: u.id, role } });
    return u;
  }

  /** Trajet Cotonou → Porto-Novo dans `hours` heures. */
  async trip(driver: { id: string; vehicleId: string }, seats = 3, hours = 3, fareXof = 0) {
    // Gratuit par défaut : les tests de réservation ne passent pas par l'étape de paiement (voir payments.helpers.ts).
    return this.s.trips.create(driver.id, {
      originLabel: 'Cotonou',
      destinationLabel: 'Porto-Novo',
      origin: COTONOU,
      destination: PORTO_NOVO,
      departureAt: new Date(Date.now() + hours * 3_600_000),
      seats,
      fareXof,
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
    // Le journal d'audit est en écriture seule en production (déclencheur) : seul le nettoyage de test le suspend, le temps d'une transaction.
    await p.$transaction([
      p.$executeRawUnsafe('ALTER TABLE "AuditLog" DISABLE TRIGGER "AuditLog_append_only"'),
      p.auditLog.deleteMany({ where: { OR: [{ actorId: { in: ids } }, { targetId: { in: ids } }] } }),
      p.$executeRawUnsafe('ALTER TABLE "AuditLog" ENABLE TRIGGER "AuditLog_append_only"'),
    ]);
    // Argent : le grand livre est en écriture seule (déclencheur), suspendu le temps du nettoyage de test uniquement.
    const paymentIds = (await p.payment.findMany({ where: { OR: [{ bookingId: { in: bookings } }, { payerId: { in: ids } }, { driverId: { in: ids } }] }, select: { id: true } })).map((x) => x.id);
    await p.$transaction([
      p.$executeRawUnsafe('ALTER TABLE "LedgerEntry" DISABLE TRIGGER "LedgerEntry_append_only"'),
      p.ledgerEntry.deleteMany({ where: { OR: [{ paymentId: { in: paymentIds } }, { userId: { in: ids } }] } }),
      p.$executeRawUnsafe('ALTER TABLE "LedgerEntry" ENABLE TRIGGER "LedgerEntry_append_only"'),
    ]);
    await p.refund.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await p.payout.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await p.payment.deleteMany({ where: { id: { in: paymentIds } } });
    await p.idempotencyRecord.deleteMany({ where: { userId: { in: ids } } });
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

/**
 * Nettoyage de test des règles financières versionnées. Les tables de versions sont en écriture seule en production
 * (déclencheur) : seul ce nettoyage les suspend, le temps d'une transaction. On garde la version 1 du Bénin
 * (valeurs par défaut) pour que chaque fichier de test reparte du même état.
 */
export async function resetPolicyVersions(p: PrismaService, opts: { countryIds?: string[] } = {}) {
  const only = opts.countryIds;
  await p.$transaction([
    p.$executeRawUnsafe('ALTER TABLE "CommissionPolicyVersion" DISABLE TRIGGER "CommissionPolicyVersion_append_only"'),
    p.$executeRawUnsafe('ALTER TABLE "CancellationPolicyVersion" DISABLE TRIGGER "CancellationPolicyVersion_append_only"'),
    p.commissionPolicyVersion.deleteMany({ where: only ? { countryId: { in: only } } : { countryId: DEFAULT_COUNTRY_ID, version: { gt: 1 } } }),
    p.cancellationPolicyVersion.deleteMany({ where: only ? { countryId: { in: only } } : { countryId: DEFAULT_COUNTRY_ID, version: { gt: 1 } } }),
    p.$executeRawUnsafe('ALTER TABLE "CommissionPolicyVersion" ENABLE TRIGGER "CommissionPolicyVersion_append_only"'),
    p.$executeRawUnsafe('ALTER TABLE "CancellationPolicyVersion" ENABLE TRIGGER "CancellationPolicyVersion_append_only"'),
  ]);
}

/** Supprime des pays de test avec leurs versions de règles (voir `resetPolicyVersions`). */
export async function deleteTestCountries(p: PrismaService, ids: string[]) {
  if (!ids.length) return;
  await resetPolicyVersions(p, { countryIds: ids });
  await p.country.deleteMany({ where: { id: { in: ids } } });
}
