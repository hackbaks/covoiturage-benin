import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AdminRoleType, ReportStatus } from '@prisma/client';
import { AdminUsersService } from '../admin/admin-users.service';
import { AuditService } from '../admin/audit.service';
import type { AuthUser } from '../auth/jwt-auth.guard';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentsService } from '../payments/payments.service';
import { PrismaService } from '../prisma/prisma.service';
import { IncidentAccessService } from './incident-access.service';
import { canHandle, canMoveIncident, canMoveMoney, canSuspend, isClosed, normalizeStatus, outcomeOfAction } from './incident-rules';
import { IncidentRow } from './incident-views';
import { ResolveIncidentDto, UpdateIncidentDto } from './incidents.dto';
import { IncidentsService } from './incidents.service';

const MIN_NOTE = 3;

/** Traitement des incidents par l'équipe : avancement, actions (remboursement, suspension, escalade) et résolution motivée. */
@Injectable()
export class IncidentsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly incidents: IncidentsService,
    private readonly access: IncidentAccessService,
    private readonly payments: PaymentsService,
    private readonly users: AdminUsersService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /** Charge le dossier si l'administrateur a le droit de le traiter ; sinon « introuvable » (on ne révèle rien). */
  private async handled(admin: AuthUser, id: string): Promise<{ incident: IncidentRow; role: AdminRoleType }> {
    const role = await this.access.staffRole(admin);
    const incident = await this.incidents.load(id);
    if (!role || !canHandle(role, incident)) throw new NotFoundException();
    return { incident, role };
  }

  private notifyAuthor(incident: IncidentRow, status: string, key: string) {
    return this.notifications.enqueue(incident.authorId, 'INCIDENT_UPDATED', { incidentId: incident.id, status }, `incident-status:${incident.id}:${key}`);
  }

  async update(admin: AuthUser, id: string, dto: UpdateIncidentDto) {
    const { incident, role } = await this.handled(admin, id);
    if (isClosed(incident.status)) throw new ConflictException('Ce dossier est clos');
    // Vocabulaire du back-office : `escalated` + `escalationReason` valent `action: ESCALATE` + `note`.
    const action = dto.action ?? (dto.escalated ? 'ESCALATE' : undefined);
    const note = (dto.note ?? dto.escalationReason)?.trim();
    const requested = normalizeStatus(dto.status);
    if (!requested && !dto.severity && !action) throw new BadRequestException('Aucune modification demandée');
    const needsNote = action && action !== 'NOTE' ? 'Un motif est obligatoire pour cette action' : null;
    if (needsNote && (!note || note.length < MIN_NOTE)) throw new BadRequestException(needsNote);
    // Une escalade depuis un dossier déjà « en investigation » ne change pas son statut.
    const target = requested === incident.status ? undefined : requested;
    if (target && !canMoveIncident(incident.status, target)) {
      throw new ConflictException(`Passage impossible de « ${incident.status} » à « ${target} »`);
    }

    const done: Record<string, unknown> = {};
    if (action === 'REFUND') done.refund = await this.refund(admin.id, role, incident, dto.refundAmountXof, note!);
    if (action === 'FREEZE') done.freeze = await this.freezeFunds(admin.id, role, incident, note!);
    if (action === 'SUSPEND_DRIVER') done.suspension = await this.suspend(admin.id, role, incident, note!);
    const escalate = action === 'ESCALATE';
    if (escalate) await this.escalate(admin.id, incident, note!);

    const nextStatus = target ?? (escalate ? 'IN_REVIEW' : undefined);
    const statusChanged = !!nextStatus && nextStatus !== incident.status && canMoveIncident(incident.status, nextStatus);
    const refunded = !!done.refund;
    await this.prisma.report.update({
      where: { id },
      data: {
        ...(statusChanged ? { status: nextStatus } : {}),
        ...(escalate ? { severity: 'CRITICAL' as const } : dto.severity ? { severity: dto.severity } : {}),
        ...(refunded ? { paymentFrozen: false } : {}),
        ...(done.freeze ? { paymentFrozen: true, paymentFreezeRequested: false } : {}),
        handledBy: incident.handledBy ?? admin.id,
      },
    });
    await this.audit.record(admin.id, 'INCIDENT_UPDATED', { type: 'Report', id }, {
      status: statusChanged ? nextStatus : null, severity: dto.severity ?? null, action: action ?? null, note: note ?? null,
    });
    if (statusChanged) await this.notifyAuthor(incident, nextStatus!, nextStatus!);
    return { id, status: statusChanged ? nextStatus : incident.status, ...done };
  }

  private async refund(adminId: string, role: AdminRoleType, incident: IncidentRow, amountXof: number | undefined, note: string) {
    if (!canMoveMoney(role)) throw new ForbiddenException('Le remboursement est réservé à la finance');
    if (!incident.paymentId) throw new BadRequestException('Aucun paiement n’est lié à cet incident');
    return this.payments.refundManually(adminId, incident.paymentId, { amountXof, reason: `Incident ${incident.id} : ${note}` });
  }

  /** Valide une demande de gel : l'équipe financière gèle les fonds que le gel automatique n'avait pas le droit de bloquer. */
  private async freezeFunds(adminId: string, role: AdminRoleType, incident: IncidentRow, note: string) {
    if (!canMoveMoney(role)) throw new ForbiddenException('Le gel des fonds est réservé à la finance');
    if (!incident.paymentId) throw new BadRequestException('Aucun paiement n’est lié à cet incident');
    return this.payments.freezePayout(adminId, incident.paymentId, `Incident ${incident.id} : ${note}`, { incidentId: incident.id });
  }

  private async suspend(adminId: string, role: AdminRoleType, incident: IncidentRow, note: string) {
    if (!canSuspend(role)) throw new ForbiddenException('La suspension est réservée à la modération');
    if (!incident.targetId) throw new BadRequestException('Cet incident ne vise aucun utilisateur');
    const driver = await this.prisma.driver.findUnique({ where: { userId: incident.targetId }, select: { userId: true } });
    if (!driver) throw new BadRequestException('La personne visée n’est pas conducteur');
    return this.users.setSuspended(adminId, incident.targetId, true, `Incident ${incident.id} : ${note}`);
  }

  /** Escalade interne : gravité critique et alerte des super-administrateurs. Aucune transmission automatique aux autorités. */
  private async escalate(adminId: string, incident: IncidentRow, note: string) {
    const supers = await this.prisma.adminRole.findMany({ where: { role: 'SUPER_ADMIN' }, select: { userId: true } });
    await Promise.all(supers.map((s) => this.notifications.enqueue(s.userId, 'INCIDENT_ESCALATED', { incidentId: incident.id }, `incident-escalated:${incident.id}:${s.userId}`)));
    await this.audit.record(adminId, 'INCIDENT_ESCALATED', { type: 'Report', id: incident.id }, { note });
  }

  // -------------------------------------------------------------- résolution

  /**
   * Résolution avec décision motivée. Un litige financier (fonds gelés) exige un choix : rembourser (totalement ou
   * partiellement) ou reverser au conducteur. L'argent bouge d'abord ; le dossier n'est clos que si ce mouvement a réussi.
   */
  async resolve(admin: AuthUser, id: string, dto: ResolveIncidentDto) {
    const { incident, role } = await this.handled(admin, id);
    if (isClosed(incident.status)) throw new ConflictException('Ce dossier est déjà clos');
    const decision = (dto.decision ?? dto.resolution ?? '').trim();
    if (decision.length < 10) throw new BadRequestException('Une décision motivée est obligatoire');
    // Vocabulaire du back-office : `action` (mesure prise) vaut issue financière, suspension ou escalade.
    const fromAction = outcomeOfAction(dto.action);
    const outcome = dto.outcome ?? fromAction.outcome;
    const suspendTarget = dto.suspendTarget ?? fromAction.suspendTarget;
    const money = outcome !== 'NO_FINANCIAL_ACTION';
    // Des fonds déjà dégelés par la finance (fiche du paiement) ne bloquent plus la clôture.
    if (incident.paymentFrozen && !money && (await this.stillFrozen(incident.paymentId))) {
      throw new BadRequestException('Des fonds sont gelés : choisissez un remboursement ou un reversement au conducteur');
    }
    if (money && !incident.paymentId) throw new BadRequestException('Aucun paiement n’est lié à cet incident');
    if (money && !canMoveMoney(role)) throw new ForbiddenException('Les mouvements d’argent sont réservés à la finance');
    if (outcome === 'REFUND_PARTIAL' && !dto.refundAmountXof) throw new BadRequestException('Indiquez le montant à rembourser');
    if (suspendTarget && !canSuspend(role)) throw new ForbiddenException('La suspension est réservée à la modération');
    if (fromAction.escalate) await this.escalate(admin.id, incident, decision.slice(0, 400));

    // Garde de clôture AVANT tout mouvement d'argent : un seul administrateur peut gagner la clôture, donc un seul remboursement.
    const status: ReportStatus = dto.status ?? 'RESOLVED';
    const closed = await this.prisma.report.updateMany({
      where: { id, status: { in: ['OPEN', 'WAITING_DETAILS', 'IN_REVIEW'] } },
      data: { status, resolution: decision, handledBy: admin.id, handledAt: new Date(), paymentFrozen: false, paymentFreezeRequested: false },
    });
    if (closed.count !== 1) throw new ConflictException('Ce dossier vient d’être clos par un autre administrateur');

    const financial: Record<string, unknown> = {};
    let suspension: unknown = null;
    try {
      if (outcome === 'REFUND_FULL' || outcome === 'REFUND_PARTIAL') {
        const amountXof = outcome === 'REFUND_PARTIAL' ? dto.refundAmountXof : undefined;
        financial.refund = await this.payments.refundManually(admin.id, incident.paymentId!, { amountXof, reason: `Incident ${id} : ${decision.slice(0, 200)}` });
      } else if (outcome === 'RELEASE_TO_DRIVER') {
        financial.release = await this.payments.releaseDispute(admin.id, incident.paymentId!);
      }
      suspension = suspendTarget ? await this.suspend(admin.id, role, incident, decision.slice(0, 400)) : null;
    } catch (e) {
      // Le mouvement d'argent a échoué : le dossier est rouvert tel qu'il était.
      await this.prisma.report.updateMany({
        where: { id, status },
        data: {
          status: incident.status, resolution: incident.resolution, handledBy: incident.handledBy, handledAt: incident.handledAt,
          paymentFrozen: incident.paymentFrozen, paymentFreezeRequested: incident.paymentFreezeRequested,
        },
      });
      throw e;
    }
    await this.audit.record(admin.id, `INCIDENT_${status}`, { type: 'Report', id }, { outcome, suspended: !!suspension, paymentId: incident.paymentId });
    await this.notifyAuthor(incident, status, status);
    return { id, status, outcome, ...financial, suspension };
  }

  /** Les fonds sont-ils encore retenus ? (paiement en litige ou reversement gelé) */
  private async stillFrozen(paymentId: string | null): Promise<boolean> {
    if (!paymentId) return false;
    const p = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { payout: { select: { status: true } } } });
    return !!p && (p.status === 'DISPUTED' || p.payout?.status === 'FROZEN');
  }
}
