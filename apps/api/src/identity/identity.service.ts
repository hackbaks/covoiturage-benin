import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IdentityStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../admin/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { isOwnedStorageKey } from '../storage/storage-keys';
import { maskPhoneForStaff } from '../admin/phone-mask';
import { RejectIdentityDto, SubmitIdentityDto } from './identity.dto';
import {
  IDENTITY_EXTENSIONS,
  IDENTITY_LINK_TTL_SECONDS,
  OwnerIdentityView,
  identityKeyPrefix,
  publicIdentityView,
  submissionBlocker,
} from './identity.rules';
import { purgeDate } from '../privacy/retention';

const MAX_PAGE = 100;

@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {}

  // ---- Utilisateur ----

  async createUploadUrl(userId: string, contentType: string) {
    const ext = IDENTITY_EXTENSIONS[contentType];
    if (!ext) throw new BadRequestException('Format accepté : JPEG, PNG ou PDF');
    const key = `${identityKeyPrefix(userId)}${randomUUID()}.${ext}`;
    return { key, ...(await this.storage.createUpload(key, contentType)) };
  }

  /** Dépose un dossier. Le passage à PENDING est une garde atomique : deux dépôts simultanés ne créent qu'un dossier. */
  async submit(userId: string, dto: SubmitIdentityDto) {
    if (!isOwnedStorageKey(dto.storageKey, 'identity', userId)) throw new ForbiddenException();

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { identityStatus: true } });
    if (!user) throw new NotFoundException();
    const blocker = submissionBlocker(user.identityStatus);
    if (blocker) throw new ConflictException(blocker);

    if (!(await this.storage.headValidated(dto.storageKey))) {
      throw new BadRequestException('Fichier introuvable ou invalide (JPEG, PNG ou PDF, 5 Mo max)');
    }
    const known = await this.prisma.identityVerification.findFirst({ where: { storageKey: dto.storageKey }, select: { id: true } });
    if (known) throw new ConflictException('Ce fichier est déjà enregistré');

    const created = await this.prisma.$transaction(async (tx) => {
      const guard = await tx.user.updateMany({
        where: { id: userId, identityStatus: { in: [IdentityStatus.NONE, IdentityStatus.REJECTED] } },
        data: { identityStatus: IdentityStatus.PENDING },
      });
      if (guard.count !== 1) throw new ConflictException('Un dossier est déjà en cours de vérification');
      return tx.identityVerification.create({
        data: { userId, documentType: dto.documentType, storageKey: dto.storageKey },
        select: { id: true, documentType: true, status: true, createdAt: true },
      });
    });
    await this.audit.record(userId, 'IDENTITY_SUBMITTED', { type: 'User', id: userId }, { verificationId: created.id });
    return created;
  }

  /** Propriétaire et administrateurs : statut détaillé. Les autres : le badge seulement. */
  async statusFor(viewerId: string, targetId: string): Promise<OwnerIdentityView | { verified: boolean }> {
    const user = await this.prisma.user.findUnique({
      where: { id: targetId },
      select: { identityStatus: true, identityVerifiedAt: true },
    });
    if (!user) throw new NotFoundException();

    const privileged = viewerId === targetId || (await this.isVerifier(viewerId));
    if (!privileged) return publicIdentityView(user.identityStatus);

    const last = await this.prisma.identityVerification.findFirst({
      where: { userId: targetId },
      orderBy: { createdAt: 'desc' },
      select: { reviewNote: true, createdAt: true },
    });
    return {
      status: user.identityStatus,
      verified: user.identityStatus === IdentityStatus.VERIFIED,
      verifiedAt: user.identityVerifiedAt,
      rejectionReason: user.identityStatus === IdentityStatus.REJECTED ? (last?.reviewNote ?? null) : null,
      submittedAt: last?.createdAt ?? null,
    };
  }

  /** Seuls les rôles de vérification (et le super-administrateur) voient le détail d'un dossier d'identité. */
  private async isVerifier(userId: string): Promise<boolean> {
    return (await this.prisma.adminRole.count({ where: { userId, role: { in: ['VERIFICATION', 'SUPER_ADMIN'] } } })) > 0;
  }

  // ---- Administration ----

  async pending(take = 50, skip = 0) {
    const rows = await this.prisma.identityVerification.findMany({
      where: { status: IdentityStatus.PENDING },
      orderBy: { createdAt: 'asc' },
      take: Math.min(Math.max(take, 1), MAX_PAGE),
      skip: Math.max(skip, 0),
      // La clé de stockage n'est jamais exposée : la lecture passe par document-url (journalisée).
      select: {
        id: true,
        userId: true,
        documentType: true,
        createdAt: true,
        user: { select: { firstName: true, lastName: true, phone: true } },
      },
    });
    return rows.map((r) => ({ ...r, user: { ...r.user, phone: maskPhoneForStaff(r.user.phone) } }));
  }

  /** Lien de lecture très court ; la consultation est écrite dans l'audit avant que le lien ne soit remis. */
  async documentUrl(adminId: string, id: string) {
    const doc = await this.prisma.identityVerification.findUnique({
      where: { id },
      select: { userId: true, storageKey: true },
    });
    if (!doc) throw new NotFoundException();
    await this.audit.record(adminId, 'IDENTITY_DOCUMENT_VIEWED', { type: 'User', id: doc.userId }, { verificationId: id });
    const url = await this.storage.downloadUrl(doc.storageKey, IDENTITY_LINK_TTL_SECONDS);
    return { url, expiresInSeconds: IDENTITY_LINK_TTL_SECONDS };
  }

  /** Le propriétaire relit sa propre pièce (dernier dossier conservé) : lien très court, consultation journalisée. */
  async myDocumentUrl(userId: string) {
    const doc = await this.prisma.identityVerification.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, storageKey: true },
    });
    if (!doc) throw new NotFoundException('Aucun document déposé');
    await this.audit.record(userId, 'IDENTITY_DOCUMENT_VIEWED', { type: 'User', id: userId }, { verificationId: doc.id });
    const url = await this.storage.downloadUrl(doc.storageKey, IDENTITY_LINK_TTL_SECONDS);
    return { url, expiresInSeconds: IDENTITY_LINK_TTL_SECONDS };
  }

  async approve(adminId: string, id: string) {
    const now = new Date();
    const doc = await this.requireDecidable(adminId, id, [IdentityStatus.PENDING]);
    await this.prisma.$transaction(async (tx) => {
      // Garde sur l'état lu : si une autre décision est passée entre-temps, aucune ligne n'est modifiée.
      const guard = await tx.identityVerification.updateMany({
        where: { id, status: doc.status },
        data: { status: IdentityStatus.VERIFIED, reviewedBy: adminId, reviewedAt: now, reviewNote: null, purgeAfter: null },
      });
      if (guard.count !== 1) throw new ConflictException('Ce dossier a déjà été traité');
      await tx.user.update({ where: { id: doc.userId }, data: { identityStatus: IdentityStatus.VERIFIED, identityVerifiedAt: now } });
      await tx.notification.create({
        data: { userId: doc.userId, channel: 'PUSH', type: 'IDENTITY_VERIFIED', payload: {}, dedupeKey: `identity:${id}:verified` },
      });
    });
    await this.audit.record(adminId, 'IDENTITY_APPROVED', { type: 'User', id: doc.userId }, { verificationId: id });
    return { id, status: IdentityStatus.VERIFIED };
  }

  /** Refuse un dossier en attente, ou retire une vérification accordée par erreur (révocation). */
  async reject(adminId: string, id: string, dto: RejectIdentityDto) {
    const reason = dto.reason?.trim();
    if (!reason) throw new BadRequestException('Un motif est obligatoire');
    const now = new Date();
    const doc = await this.requireDecidable(adminId, id, [IdentityStatus.PENDING, IdentityStatus.VERIFIED]);
    const purgeAfter = purgeDate(now, await this.settings.identityRejectedPurgeDays());

    await this.prisma.$transaction(async (tx) => {
      const guard = await tx.identityVerification.updateMany({
        where: { id, status: doc.status },
        data: { status: IdentityStatus.REJECTED, reviewedBy: adminId, reviewedAt: now, reviewNote: reason, purgeAfter },
      });
      if (guard.count !== 1) throw new ConflictException('Ce dossier a déjà été traité');
      await tx.user.update({ where: { id: doc.userId }, data: { identityStatus: IdentityStatus.REJECTED, identityVerifiedAt: null } });
      await tx.notification.create({
        data: { userId: doc.userId, channel: 'PUSH', type: 'IDENTITY_REJECTED', payload: { note: reason }, dedupeKey: `identity:${id}:rejected` },
      });
    });
    await this.audit.record(
      adminId,
      'IDENTITY_REJECTED',
      { type: 'User', id: doc.userId },
      { verificationId: id, reason, revoked: doc.status === IdentityStatus.VERIFIED },
    );
    return { id, status: IdentityStatus.REJECTED, purgeAfter };
  }

  private async requireDecidable(adminId: string, id: string, allowed: IdentityStatus[]) {
    const doc = await this.prisma.identityVerification.findUnique({ where: { id }, select: { userId: true, status: true } });
    if (!doc) throw new NotFoundException();
    if (doc.userId === adminId) throw new ForbiddenException('Vous ne pouvez pas décider de votre propre dossier');
    if (!allowed.includes(doc.status)) throw new ConflictException('Ce dossier a déjà été traité');
    return doc;
  }
}
