import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AdminRoleType, DocumentType } from '@prisma/client';
import { DRIVER_REQUIREMENT_TYPES, VEHICLE_REQUIREMENT_TYPES } from '../drivers/document-requirements';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { AuditService } from './audit.service';

/** Paramètres modifiables depuis le back-office : seules ces clés, avec leurs bornes, sont acceptées. */
export const SETTING_SCHEMAS = {
  fare: z.object({
    perKmXof: z.number().int().min(0).max(1000),
    minXof: z.number().int().min(0).max(100_000),
    maxXof: z.number().int().min(0).max(1_000_000),
    capMultiplier: z.number().min(0.5).max(3),
  }).refine((f) => f.minXof <= f.maxXof, { message: 'minXof doit être ≤ maxXof' }),
  'fare.cap': z.object({
    enabled: z.boolean(),
    perKmXof: z.number().int().min(1).max(10_000).nullable(),
    marginPct: z.number().int().min(0).max(200),
  }),
  'drivers.documents': z.object({
    version: z.number().int().min(1).max(10_000),
    driver: z.array(z.nativeEnum(DocumentType)).min(1).refine((a) => a.every((t) => DRIVER_REQUIREMENT_TYPES.includes(t)), 'Type de pièce non admis pour un conducteur').refine((a) => new Set(a).size === a.length, 'Types en double'),
    vehicle: z.array(z.nativeEnum(DocumentType)).refine((a) => a.every((t) => VEHICLE_REQUIREMENT_TYPES.includes(t)), 'Type de pièce non admis pour un véhicule').refine((a) => new Set(a).size === a.length, 'Types en double'),
    expiryRequired: z.array(z.nativeEnum(DocumentType)),
  }),
  'limits.tripsPer24h': z.number().int().min(1).max(50),
  'booking.responseHours': z.number().int().min(1).max(72),
  'trips.archiveAfterDays': z.number().int().min(1).max(365),
  'trips.searchVisibleDaysBefore': z.number().int().min(1).max(365),
  'search.maxSaved': z.number().int().min(1).max(100),
  'reviews.windowDays': z.number().int().min(1).max(60),
  'reviews.lowRatingThreshold': z.number().min(1).max(5),
  'reviews.minCountForRanking': z.number().int().min(1).max(500),
  'booking.modifyUntilHours': z.number().int().min(0).max(72),
  'identity.rejectedPurgeDays': z.number().int().min(1).max(365),
  'replacement.radiusKm': z.number().int().min(30).max(50),
  'replacement.offerHours': z.number().int().min(1).max(48),
  'vehicles.requireVerified': z.boolean(),
  'corridors.required': z.boolean(),
  'corridors.radiusKm': z.number().int().min(2).max(100),
  'emergency.numbers': z.array(z.object({ label: z.string().min(1).max(60), number: z.string().regex(/^\+?[0-9]{2,15}$/) })).min(1).max(8),
  abuse: z.object({
    passengersPerDay: z.number().int().min(1).max(200),
    tripsPer7d: z.number().int().min(1).max(500),
    cancelRate: z.number().min(0.05).max(1),
    cancelMinBookings: z.number().int().min(1).max(100),
    reporters: z.number().int().min(1).max(50),
  }).partial(),
} as const;

export type SettingKey = keyof typeof SETTING_SCHEMAS;

@Injectable()
export class AdminSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  /** Valeurs actuelles (enregistrées ou par défaut) pour toutes les clés autorisées. */
  async all() {
    const stored = await this.prisma.setting.findMany();
    const byKey = new Map(stored.map((s) => [s.key, s]));
    return {
      fare: byKey.get('fare')?.value ?? (await this.settings.fare()),
      'fare.cap': byKey.get('fare.cap')?.value ?? (await this.settings.fareCap()),
      'drivers.documents': byKey.get('drivers.documents')?.value ?? (await this.settings.documentRequirements()),
      'limits.tripsPer24h': byKey.get('limits.tripsPer24h')?.value ?? (await this.settings.maxTripsPer24h()),
      'booking.responseHours': byKey.get('booking.responseHours')?.value ?? (await this.settings.bookingResponseHours()),
      'trips.archiveAfterDays': byKey.get('trips.archiveAfterDays')?.value ?? (await this.settings.tripArchiveAfterDays()),
      'trips.searchVisibleDaysBefore': byKey.get('trips.searchVisibleDaysBefore')?.value ?? (await this.settings.tripSearchVisibleDaysBefore()),
      'search.maxSaved': byKey.get('search.maxSaved')?.value ?? (await this.settings.maxSavedSearches()),
      'reviews.windowDays': byKey.get('reviews.windowDays')?.value ?? (await this.settings.reviewWindowDays()),
      'reviews.lowRatingThreshold': byKey.get('reviews.lowRatingThreshold')?.value ?? (await this.settings.reviewRanking()).lowRatingThreshold,
      'reviews.minCountForRanking': byKey.get('reviews.minCountForRanking')?.value ?? (await this.settings.reviewRanking()).minCountForRanking,
      'booking.modifyUntilHours': byKey.get('booking.modifyUntilHours')?.value ?? (await this.settings.bookingModifyUntilHours()),
      'identity.rejectedPurgeDays': byKey.get('identity.rejectedPurgeDays')?.value ?? (await this.settings.identityRejectedPurgeDays()),
      'replacement.radiusKm': byKey.get('replacement.radiusKm')?.value ?? (await this.settings.replacementRadiusKm()),
      'replacement.offerHours': byKey.get('replacement.offerHours')?.value ?? (await this.settings.replacementOfferHours()),
      'vehicles.requireVerified': byKey.get('vehicles.requireVerified')?.value ?? (await this.settings.vehiclesRequireVerified()),
      'corridors.required': byKey.get('corridors.required')?.value ?? (await this.settings.corridorsRequired()),
      'corridors.radiusKm': byKey.get('corridors.radiusKm')?.value ?? (await this.settings.corridorRadiusKm()),
      'emergency.numbers': byKey.get('emergency.numbers')?.value ?? (await this.settings.emergencyNumbers()),
      abuse: byKey.get('abuse')?.value ?? (await this.settings.abuseThresholds()),
    };
  }

  async set(adminId: string, key: string, value: unknown, reason?: string) {
    if (!(key in SETTING_SCHEMAS)) throw new NotFoundException('Paramètre inconnu');
    const why = reason?.trim() ?? '';
    if (why.length < 5 || why.length > 300) throw new BadRequestException('Un motif de 5 à 300 caractères est obligatoire pour modifier un paramètre');
    const parsed = SETTING_SCHEMAS[key as SettingKey].safeParse(value);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues.map((i) => `${i.path.join('.') || key} : ${i.message}`));
    const before = await this.prisma.setting.findUnique({ where: { key } });
    await this.settings.set(key, parsed.data);
    await this.audit.record(adminId, 'SETTING_CHANGED', { type: 'Setting', id: key }, { before: (before?.value ?? null) as never, after: parsed.data as never, reason: why });
    return { key, value: parsed.data };
  }

  // ------------------------------------------------------------------ rôles

  roles() {
    return this.prisma.adminRole.findMany({ select: { userId: true, role: true, user: { select: { firstName: true, phone: true } } } });
  }

  async grant(adminId: string, userId: string, role: AdminRoleType) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (!user || user.status !== 'ACTIVE') throw new NotFoundException();
    await this.prisma.adminRole.upsert({ where: { userId }, update: { role }, create: { userId, role } });
    await this.audit.record(adminId, 'ADMIN_ROLE_GRANTED', { type: 'User', id: userId }, { role });
    return { userId, role };
  }

  async revoke(adminId: string, userId: string) {
    const target = await this.prisma.adminRole.findUnique({ where: { userId } });
    if (!target) throw new NotFoundException();
    if (userId === adminId) throw new BadRequestException('Vous ne pouvez pas retirer votre propre rôle');
    if (target.role === 'SUPER_ADMIN' && (await this.prisma.adminRole.count({ where: { role: 'SUPER_ADMIN' } })) <= 1) {
      throw new ConflictException('Il doit rester au moins un super-administrateur');
    }
    await this.prisma.adminRole.delete({ where: { userId } });
    await this.audit.record(adminId, 'ADMIN_ROLE_REVOKED', { type: 'User', id: userId }, { role: target.role });
    return { userId, revoked: true };
  }
}
