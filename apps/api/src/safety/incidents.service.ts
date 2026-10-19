import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, ReportStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../admin/audit.service';
import type { AuthUser } from '../auth/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { IncidentAccessService } from './incident-access.service';
import {
  FINANCIAL_CATEGORIES, INCIDENT_CATEGORIES, INCIDENT_EXTENSIONS, MAX_ATTACHMENTS, canHandle, freezeAllowedByState, incidentKeyPrefix, isClosed, isHandler, isOwnAttachment, normalizeStatus,
} from './incident-rules';
import { INCIDENT_INCLUDE, IncidentRow, PaymentSummary, authorView, listItem, staffView, targetView } from './incident-views';
import { CreateIncidentDto, IncidentListQueryDto } from './incidents.dto';
import { resolveReportContext } from './report-context';

export const MAX_INCIDENTS_PER_DAY = 10;
const ATTACHMENT_LINK_SECONDS = 120;
/** Un incident ouvert avec des fonds gelés doit être traité : la file d'astreinte est prévenue dès la création. */
const STAFF_TO_ALERT = ['SUPER_ADMIN', 'SUPPORT', 'MODERATION'] as const;
const DAY_MS = 86_400_000;
const OPEN_STATUSES: ReportStatus[] = ['OPEN', 'WAITING_DETAILS', 'IN_REVIEW'];
/** Les messages de l'auteur à l'équipe sont regroupés : au plus une notification par dossier et par tranche de ce nombre de minutes. */
const STAFF_MESSAGE_WINDOW_MS = 10 * 60_000;

/** Les motifs enregistrés qui correspondent à une catégorie (la catégorie elle-même et les anciens motifs rattachés). */
function reasonsFor(category: string): string[] {
  const legacy: Record<string, string[]> = {
    BEHAVIOR: ['HARASSMENT'], SAFETY: ['DANGEROUS_DRIVING'], BOOKING_DISPUTE: ['NO_SHOW'], PAYMENT: ['OVERCHARGING'],
  };
  return [category, ...(legacy[category] ?? [])];
}

interface FreezeDecision {
  allowed: boolean;
  driverId: string | null;
  /** Gels automatiques de ce conducteur sur 30 jours, avant ce signalement. */
  driverFreezes: number;
  reason: 'STATE' | 'AUTHOR_CAP' | 'DRIVER_CAP' | null;
  alertAt?: number;
}

@Injectable()
export class IncidentsService {
  private readonly logger = new Logger(IncidentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly payments: PaymentsService,
    private readonly audit: AuditService,
    private readonly access: IncidentAccessService,
    private readonly settings: SettingsService,
  ) {}

  /** Lien de dépôt d'une preuve (capture, note, enregistrement) : stockage privé, clé propre à l'auteur. */
  async createUploadUrl(userId: string, contentType: string) {
    const ext = INCIDENT_EXTENSIONS[contentType];
    if (!ext) throw new BadRequestException('Format accepté : JPEG, PNG ou PDF');
    const key = `${incidentKeyPrefix(userId)}${randomUUID()}.${ext}`;
    return { key, ...(await this.storage.createUpload(key, contentType)) };
  }

  // ------------------------------------------------------------- création

  async create(userId: string, dto: CreateIncidentDto, now = new Date()) {
    const recent = await this.prisma.report.count({ where: { authorId: userId, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } });
    if (recent >= MAX_INCIDENTS_PER_DAY) throw new HttpException('Trop de signalements aujourd’hui', HttpStatus.TOO_MANY_REQUESTS);
    if (!(INCIDENT_CATEGORIES as readonly string[]).includes(dto.category)) throw new BadRequestException('Catégorie inconnue');

    const attachments = await this.checkAttachments(userId, dto.attachments);
    const payment = dto.paymentId ? await this.ownPayment(userId, dto.paymentId, dto.bookingId) : null;
    const ctx = await resolveReportContext(this.prisma, userId, {
      targetId: dto.targetId,
      tripId: dto.tripId,
      bookingId: dto.bookingId ?? payment?.bookingId,
    });
    if (!ctx.targetId && !ctx.tripId && !ctx.bookingId) throw new BadRequestException('Indiquez la personne, le trajet, la réservation ou le paiement concernés');

    const financial = FINANCIAL_CATEGORIES.includes(dto.category);
    const paymentId = payment?.id ?? (financial && ctx.bookingId ? await this.activePaymentOf(ctx.bookingId, userId) : null);
    // Le gel automatique est borné : sinon un simple signalement suffirait à bloquer l'argent d'un conducteur.
    const decision = financial && paymentId ? await this.freezeDecision(userId, paymentId, now) : null;

    const report = await this.prisma.report.create({
      data: {
        authorId: userId, targetId: ctx.targetId, tripId: ctx.tripId, bookingId: ctx.bookingId, paymentId,
        reason: dto.category, details: dto.description, severity: dto.severity, attachments: attachments as Prisma.InputJsonValue,
        paymentFreezeRequested: !!decision && !decision.allowed,
      },
      select: { id: true, status: true, createdAt: true },
    });

    // Litige financier autorisé : les fonds restent en séquestre (ou le reversement est suspendu) jusqu'à la décision.
    const frozen = decision?.allowed && paymentId ? await this.freeze(paymentId, report.id) : false;
    if (frozen) await this.prisma.report.update({ where: { id: report.id }, data: { paymentFrozen: true, autoFrozenAt: now } });
    if (decision) await this.alertDriverPattern(decision, report.id, frozen);

    await this.audit.record(userId, 'INCIDENT_CREATED', { type: 'Report', id: report.id }, {
      category: dto.category, severity: dto.severity, paymentFrozen: frozen, paymentFreezeRequested: !!decision && !decision.allowed,
    });
    await this.notifications.enqueue(userId, 'INCIDENT_RECEIVED', { incidentId: report.id }, `incident-received:${report.id}`);
    await this.alertStaff(report.id, financial || !!paymentId);
    return { id: report.id, status: report.status, category: dto.category, severity: dto.severity, paymentFrozen: frozen, paymentFreezeRequested: !!decision && !decision.allowed, createdAt: report.createdAt };
  }

  private async checkAttachments(userId: string, keys: string[] | undefined): Promise<string[]> {
    const unique = [...new Set(keys ?? [])];
    if (unique.length > MAX_ATTACHMENTS) throw new BadRequestException(`${MAX_ATTACHMENTS} pièces jointes au maximum`);
    for (const key of unique) {
      if (!isOwnAttachment(userId, key)) throw new BadRequestException('Pièce jointe invalide : utilisez les liens fournis par /incidents/upload-url');
      if (!(await this.storage.headValidated(key))) throw new BadRequestException('Pièce jointe introuvable ou invalide (JPEG, PNG ou PDF, 5 Mo max)');
    }
    return unique;
  }

  /** Le paiement signalé doit être celui de l'auteur (payeur ou conducteur concerné) et correspondre à la réservation indiquée. */
  private async ownPayment(userId: string, paymentId: string, bookingId?: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment || (payment.payerId !== userId && payment.driverId !== userId)) throw new NotFoundException('Paiement introuvable');
    if (bookingId && payment.bookingId !== bookingId) throw new BadRequestException('Ce paiement ne correspond pas à cette réservation');
    return payment;
  }

  private async activePaymentOf(bookingId: string, userId: string): Promise<string | null> {
    const payment = await this.prisma.payment.findFirst({
      where: { bookingId, status: { in: ['HELD', 'RELEASED', 'DISPUTED'] }, OR: [{ payerId: userId }, { driverId: userId }] },
      select: { id: true },
    });
    return payment?.id ?? null;
  }

  /**
   * Le gel automatique est-il permis ? Trajet commencé ou terminé et réservation acceptée, moins de gels ouverts que le plafond
   * pour cet auteur, et moins de gels sur 30 jours que le plafond pour ce conducteur (paramétrables). Sinon : demande de gel.
   */
  private async freezeDecision(userId: string, paymentId: string, now: Date): Promise<FreezeDecision> {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      select: { driverId: true, booking: { select: { status: true, trip: { select: { status: true } } } } },
    });
    if (!payment) return { allowed: false, driverId: null, driverFreezes: 0, reason: 'STATE' };
    const limits = await this.settings.incidentFreezeLimits();
    const since = new Date(now.getTime() - 30 * DAY_MS);
    const [openByAuthor, driverFreezes] = await Promise.all([
      this.prisma.report.count({ where: { authorId: userId, paymentFrozen: true, status: { in: OPEN_STATUSES } } }),
      this.driverFreezeCount(payment.driverId, since),
    ]);
    const stateOk = freezeAllowedByState(payment.booking.trip.status, payment.booking.status);
    const reason = !stateOk ? 'STATE' : openByAuthor >= limits.maxOpenPerAuthor ? 'AUTHOR_CAP' : driverFreezes >= limits.maxPerDriver30d ? 'DRIVER_CAP' : null;
    return { allowed: reason === null, driverId: payment.driverId, driverFreezes, reason, alertAt: limits.driverAlertAt };
  }

  /** Gels automatiques déjà appliqués aux paiements de ce conducteur depuis `since` (même si les dossiers sont résolus depuis). */
  private async driverFreezeCount(driverId: string, since: Date): Promise<number> {
    const rows = await this.prisma.$queryRaw<{ n: number }[]>(Prisma.sql`
      SELECT COUNT(*)::int AS n FROM "Report" r JOIN "Payment" p ON p.id = r."paymentId"
      WHERE p."driverId" = ${driverId} AND r."autoFrozenAt" >= (${since.toISOString()}::timestamptz AT TIME ZONE 'UTC')`);
    return rows[0]?.n ?? 0;
  }

  /** Un même conducteur qui cumule les gels sur 30 jours (appliqués ou demandés) : l'équipe est prévenue, c'est peut-être un abus. */
  private async alertDriverPattern(decision: FreezeDecision, incidentId: string, frozen: boolean) {
    if (!decision.driverId || decision.alertAt === undefined) return;
    const count = decision.driverFreezes + (frozen ? 1 : 0);
    if (count < decision.alertAt) return;
    const staff = await this.prisma.adminRole.findMany({ where: { role: { in: [...STAFF_TO_ALERT, 'FINANCE'] } }, select: { userId: true } });
    await Promise.all(staff.map((s) => this.notifications.enqueue(s.userId, 'FREEZE_PATTERN_ALERT', { incidentId, freezes: count }, `freeze-pattern:${incidentId}:${s.userId}`)));
  }

  /** Gèle les fonds ; si c'est impossible (reversement déjà effectué, remboursé…), le dossier est créé quand même, sans gel. */
  private async freeze(paymentId: string, incidentId: string): Promise<boolean> {
    try {
      await this.payments.freezePayout(null, paymentId, `Incident ${incidentId}`, { incidentId });
      return true;
    } catch (e) {
      if (e instanceof ConflictException) {
        this.logger.warn(`Incident ${incidentId} : fonds non gelables (${e.message})`);
        return false;
      }
      throw e;
    }
  }

  private async alertStaff(incidentId: string, financial: boolean) {
    const roles = financial ? [...STAFF_TO_ALERT, 'FINANCE' as const] : [...STAFF_TO_ALERT];
    const staff = await this.prisma.adminRole.findMany({ where: { role: { in: roles } }, select: { userId: true } });
    await Promise.all(staff.map((s) => this.notifications.enqueue(s.userId, 'INCIDENT_STAFF_ALERT', { incidentId }, `incident-alert:${incidentId}:${s.userId}`)));
  }

  // -------------------------------------------------------------- lecture

  async list(viewer: AuthUser, q: IncidentListQueryDto) {
    // Un rôle qui ne traite pas les incidents (VERIFICATION…) est traité comme un simple utilisateur.
    const staffRole = await this.access.staffRole(viewer);
    const role = isHandler(staffRole) ? staffRole : null;
    const take = Math.min(q.take ?? 20, 100);
    const skip = q.skip ?? 0;
    const where: Prisma.ReportWhereInput = {
      ...(role ? (role === 'FINANCE' ? { OR: [{ reason: { in: [...reasonsFor('PAYMENT'), ...reasonsFor('BOOKING_DISPUTE')] } }, { paymentId: { not: null } }] } : {}) : { authorId: viewer.id }),
      ...(q.status ? { status: normalizeStatus(q.status) as ReportStatus } : {}),
      ...(q.severity ? { severity: q.severity as 'LOW' | 'MEDIUM' | 'CRITICAL' } : {}),
      ...(q.category ? { reason: { in: reasonsFor(q.category) } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.report.findMany({ where, orderBy: [{ createdAt: 'desc' }], take, skip, include: { author: { select: { firstName: true, lastName: true } } } }),
      this.prisma.report.count({ where }),
    ]);
    return { total, take, skip, items: rows.map((r) => listItem(r, !!role)) };
  }

  async get(viewer: AuthUser, id: string) {
    const incident = await this.load(id);
    const role = await this.access.staffRole(viewer);
    if (role && canHandle(role, incident)) return this.staffDetail(viewer.id, incident);
    if (incident.authorId === viewer.id) return authorView(incident);
    if (incident.targetId === viewer.id) return targetView(incident);
    throw new NotFoundException();
  }

  private async staffDetail(adminId: string, incident: IncidentRow) {
    const payment = incident.paymentId ? await this.paymentSummary(incident.paymentId) : null;
    const keys = Array.isArray(incident.attachments) ? (incident.attachments as string[]) : [];
    const attachments = await Promise.all(keys.map(async (key) => ({ key, url: await this.storage.downloadUrl(key, ATTACHMENT_LINK_SECONDS) })));
    await this.audit.record(adminId, 'INCIDENT_VIEWED', { type: 'Report', id: incident.id });
    return staffView(incident, payment, attachments);
  }

  private async paymentSummary(paymentId: string): Promise<PaymentSummary | null> {
    const p = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { payout: { select: { status: true } } } });
    return p ? { id: p.id, status: p.status, passengerPaysXof: p.passengerPaysXof, refundedXof: p.refundedXof, payoutStatus: p.payout?.status ?? null } : null;
  }

  async load(id: string): Promise<IncidentRow> {
    const incident = await this.prisma.report.findUnique({ where: { id }, include: INCIDENT_INCLUDE });
    if (!incident) throw new NotFoundException();
    return incident;
  }

  // ------------------------------------------------------------- échanges

  /** Échange auteur <-> équipe. La personne visée n'écrit pas dans le dossier. L'autre partie est prévenue. */
  async addMessage(viewer: AuthUser, id: string, body: string, internal = false) {
    const incident = await this.load(id);
    const role = await this.access.staffRole(viewer);
    const staff = !!role && canHandle(role, incident);
    if (!staff && incident.authorId !== viewer.id) throw new NotFoundException();
    if (internal && !staff) throw new ForbiddenException('Les notes internes sont réservées à l’équipe');
    if (!staff && isClosed(incident.status)) throw new ConflictException('Ce dossier est clos : ouvrez un nouvel incident si besoin');

    if (!staff) {
      const max = await this.settings.maxIncidentMessagesPerAuthor();
      const written = await this.prisma.reportMessage.count({ where: { reportId: id, authorId: viewer.id } });
      if (written >= max) throw new HttpException('Trop de messages sur ce dossier : attendez la réponse de l’équipe', HttpStatus.TOO_MANY_REQUESTS);
    }
    const message = await this.prisma.reportMessage.create({ data: { reportId: id, authorId: viewer.id, isStaff: staff, internal, body }, select: { id: true, createdAt: true } });
    if (staff) {
      await this.audit.record(viewer.id, internal ? 'INCIDENT_NOTE_ADDED' : 'INCIDENT_MESSAGE_SENT', { type: 'Report', id });
      if (!internal) await this.notifications.enqueue(incident.authorId, 'INCIDENT_MESSAGE', { incidentId: id }, `incident-message:${message.id}`);
    } else {
      const recipients = incident.handledBy ? [incident.handledBy] : (await this.prisma.adminRole.findMany({ where: { role: { in: [...STAFF_TO_ALERT] } }, select: { userId: true } })).map((s) => s.userId);
      await Promise.all(recipients.map((uid) => this.notifications.enqueue(uid, 'INCIDENT_MESSAGE', { incidentId: id }, `incident-message:${id}:${uid}:${Math.floor(Date.now() / STAFF_MESSAGE_WINDOW_MS)}`)));
    }
    return { id: message.id, fromStaff: staff, internal, createdAt: message.createdAt };
  }
}
