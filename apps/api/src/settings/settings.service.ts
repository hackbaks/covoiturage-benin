import { BadRequestException, ConflictException, Global, Injectable, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AbuseThresholds, DEFAULT_THRESHOLDS } from '../abuse/abuse.rules';
import { DEFAULT_DOCUMENT_REQUIREMENTS, DocumentRequirements } from '../drivers/document-requirements';
import { DEFAULT_FARE_CAP, DEFAULT_FARE_SETTINGS, FareCapSettings, FareSettings } from '../trips/fare';
import { DEFAULT_CORRIDOR_RADIUS_KM, DEFAULT_COUNTRY_ID } from '../countries/countries.constants';
import {
  CancellationPolicy, CancellationTier, CommissionPayer, CommissionMode, CommissionPolicy, DEFAULT_CANCELLATION, DEFAULT_COMMISSION,
  validateCancellationPolicy, validateCommissionPolicy,
} from '../payments/money';

const TTL_MS = 60_000;
/** Valeurs par défaut du code pour les réglages numériques par pays (source unique : lues par le service et par l'écran des réglages). */
export const DEFAULT_BOOKING_RESPONSE_HOURS = 12;
export const DEFAULT_TRIPS_PER_24H = 6;
/** D'où vient la valeur effective d'un réglage : propre au pays, global, ou valeur par défaut du code. */
export type SettingOrigin = 'country' | 'global' | 'default';
const EPOCH = new Date(0);
/** Reprises autorisées quand plusieurs publications visent le même numéro de version en même temps. */
const MAX_PUBLISH_RETRIES = 6;
/** Une version peut être programmée au plus un an à l'avance. */
const MAX_SCHEDULE_AHEAD_MS = 366 * 86_400_000;

/** Une politique avec son numéro de version et sa date d'effet. `id` est vide pour la valeur par défaut du code (aucune version enregistrée). */
export interface VersionedPolicy<T> {
  id: string;
  version: number;
  effectiveFrom: Date;
  policy: T;
}

export interface PublishOptions {
  adminId?: string | null;
  reason?: string | null;
  /** Date d'entrée en vigueur : maintenant par défaut, au plus un an plus tard. */
  effectiveFrom?: Date;
}

/** Paramètres métier modifiables depuis le back-office (table `Setting`), avec valeurs par défaut. */
@Injectable()
export class SettingsService {
  private cache = new Map<string, { value: unknown; expires: number }>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Ordre de résolution : réglage du pays (si un pays est donné), puis réglage global, puis valeur par défaut du code.
   * Le cache est propre à chaque couple (pays, clé).
   */
  private async raw<T>(key: string, fallback: T, countryId?: string): Promise<T> {
    const cacheKey = countryId ? `${countryId}:${key}` : key;
    const hit = this.cache.get(cacheKey);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    let stored: unknown;
    if (countryId) {
      const local = await this.prisma.countrySetting.findUnique({ where: { countryId_key: { countryId, key } } });
      stored = local?.value;
    }
    if (stored === undefined || stored === null) stored = (await this.prisma.setting.findUnique({ where: { key } }))?.value;
    const value = (stored as T | undefined | null) ?? fallback;
    this.cache.set(cacheKey, { value, expires: Date.now() + TTL_MS });
    return value;
  }

  /**
   * Origine de la valeur effective d'une clé pour un pays : même ordre que `raw` (pays, puis global, puis défaut du code),
   * lu directement en base (jamais dans le cache : l'écran d'administration doit montrer l'état réel).
   */
  async originOf(key: string, countryId: string): Promise<SettingOrigin> {
    const local = await this.prisma.countrySetting.findUnique({ where: { countryId_key: { countryId, key } } });
    if (local?.value !== undefined && local?.value !== null) return 'country';
    const global = await this.prisma.setting.findUnique({ where: { key } });
    return global?.value !== undefined && global?.value !== null ? 'global' : 'default';
  }

  async fare(countryId?: string): Promise<FareSettings> {
    return { ...DEFAULT_FARE_SETTINGS, ...(await this.raw<Partial<FareSettings>>('fare', {}, countryId)) };
  }

  /** Pièces exigées pour publier (conducteur et véhicule) dans le pays, avec le numéro de version de la politique. */
  async documentRequirements(countryId?: string): Promise<DocumentRequirements> {
    return { ...DEFAULT_DOCUMENT_REQUIREMENTS, ...(await this.raw<Partial<DocumentRequirements>>('drivers.documents', {}, countryId)) };
  }

  /** Plafond de prix du pays (inactif par défaut : prix libre). */
  async fareCap(countryId?: string): Promise<FareCapSettings> {
    return { ...DEFAULT_FARE_CAP, ...(await this.raw<Partial<FareCapSettings>>('fare.cap', {}, countryId)) };
  }

  /**
   * Numéros d'urgence affichés par l'application. Valeurs par défaut À VÉRIFIER avant la mise en
   * production (et modifiables depuis le back-office) : l'application n'appelle pas les secours.
   */
  async emergencyNumbers(): Promise<{ label: string; number: string }[]> {
    return this.raw('emergency.numbers', [
      { label: 'Police / Gendarmerie', number: '117' },
      { label: 'Sapeurs-pompiers', number: '118' },
      { label: 'Urgence médicale', number: '112' },
    ]);
  }

  async abuseThresholds(): Promise<AbuseThresholds> {
    return { ...DEFAULT_THRESHOLDS, ...(await this.raw<Partial<AbuseThresholds>>('abuse', {})) };
  }

  /** Délai accordé au conducteur pour répondre à une demande de place (heures). */
  async bookingResponseHours(countryId?: string): Promise<number> {
    return Number(await this.raw<number>('booking.responseHours', DEFAULT_BOOKING_RESPONSE_HOURS, countryId));
  }

  /** Nombre maximal de trajets qu'un conducteur peut publier sur 24 h (anti-détournement en taxi). */
  async maxTripsPer24h(countryId?: string): Promise<number> {
    return Number(await this.raw<number>('limits.tripsPer24h', DEFAULT_TRIPS_PER_24H, countryId));
  }

  /** Jours après lesquels un trajet terminé ou annulé est archivé automatiquement. */
  async tripArchiveAfterDays(): Promise<number> {
    return Number(await this.raw<number>('trips.archiveAfterDays', 30));
  }

  /** Un trajet n'apparaît dans la recherche que s'il part dans moins de N jours. */
  async tripSearchVisibleDaysBefore(): Promise<number> {
    return Number(await this.raw<number>('trips.searchVisibleDaysBefore', 30));
  }

  /** Nombre maximal de recherches sauvegardées par utilisateur. */
  async maxSavedSearches(): Promise<number> {
    return Number(await this.raw<number>('search.maxSaved', 20));
  }

  /** Jours pendant lesquels une évaluation reste possible après la fin du trajet. */
  async reviewWindowDays(): Promise<number> {
    return Number(await this.raw<number>('reviews.windowDays', 7));
  }

  /** Seuils de déprioritisation des conducteurs très mal notés dans le classement. */
  async reviewRanking(): Promise<{ lowRatingThreshold: number; minCountForRanking: number }> {
    const [lowRatingThreshold, minCountForRanking] = await Promise.all([
      this.raw<number>('reviews.lowRatingThreshold', 3),
      this.raw<number>('reviews.minCountForRanking', 5),
    ]);
    return { lowRatingThreshold: Number(lowRatingThreshold), minCountForRanking: Number(minCountForRanking) };
  }

  /** Un passager peut modifier le nombre de places jusqu'à N heures avant le départ. */
  async bookingModifyUntilHours(): Promise<number> {
    return Number(await this.raw<number>('booking.modifyUntilHours', 2));
  }

  /** Rayon (km) de la recherche d'un trajet de remplacement autour du départ et de l'arrivée initiaux. */
  async replacementRadiusKm(): Promise<number> {
    return Number(await this.raw<number>('replacement.radiusKm', 40));
  }

  /** Durée (heures) pendant laquelle une proposition de remplacement reste valable. */
  async replacementOfferHours(): Promise<number> {
    return Number(await this.raw<number>('replacement.offerHours', 6));
  }

  /** Délai (jours) avant la purge d'un document d'identité rejeté. */
  async identityRejectedPurgeDays(): Promise<number> {
    return Number(await this.raw<number>('identity.rejectedPurgeDays', 30));
  }

  /** Si vrai, seul un véhicule vérifié peut servir à publier un trajet. */
  async vehiclesRequireVerified(countryId?: string): Promise<boolean> {
    return (await this.raw<unknown>('vehicles.requireVerified', false, countryId)) === true;
  }

  /** Si vrai, un trajet ne peut être publié que sur un corridor ouvert (voir `Corridor`). Faux par défaut : les corridors se configurent d'abord. */
  async corridorsRequired(countryId?: string): Promise<boolean> {
    return (await this.raw<unknown>('corridors.required', false, countryId)) === true;
  }

  /** Rayon (km) autour d'une ville dans lequel un départ ou une arrivée est rattaché à un corridor. */
  async corridorRadiusKm(countryId?: string): Promise<number> {
    return Number(await this.raw<number>('corridors.radiusKm', DEFAULT_CORRIDOR_RADIUS_KM, countryId));
  }

  // ------------------------------------------------- règles financières versionnées

  private commissionOf(r: { mode: string; value: number; chargedTo: string }): CommissionPolicy {
    return { mode: r.mode as CommissionMode, value: r.value, chargedTo: r.chargedTo as CommissionPayer };
  }

  private tiersOf(tiers: unknown): CancellationPolicy {
    const list = Array.isArray(tiers) ? (tiers as CancellationTier[]) : [];
    return { tiers: list.length ? list : DEFAULT_CANCELLATION.tiers };
  }

  /** Commission en vigueur dans le pays (celle d'une réservation créée maintenant). */
  async commissionVersion(countryId: string = DEFAULT_COUNTRY_ID, now = new Date()): Promise<VersionedPolicy<CommissionPolicy>> {
    const row = await this.prisma.commissionPolicyVersion.findFirst({ where: { countryId, effectiveFrom: { lte: now } }, orderBy: { version: 'desc' } });
    if (!row) return { id: '', version: 0, effectiveFrom: EPOCH, policy: DEFAULT_COMMISSION };
    return { id: row.id, version: row.version, effectiveFrom: row.effectiveFrom, policy: this.commissionOf(row) };
  }

  async cancellationVersion(countryId: string = DEFAULT_COUNTRY_ID, now = new Date()): Promise<VersionedPolicy<CancellationPolicy>> {
    const row = await this.prisma.cancellationPolicyVersion.findFirst({ where: { countryId, effectiveFrom: { lte: now } }, orderBy: { version: 'desc' } });
    if (!row) return { id: '', version: 0, effectiveFrom: EPOCH, policy: DEFAULT_CANCELLATION };
    return { id: row.id, version: row.version, effectiveFrom: row.effectiveFrom, policy: this.tiersOf(row.tiers) };
  }

  /** Commission en vigueur (sans le numéro de version). */
  async commission(countryId?: string): Promise<CommissionPolicy> {
    return (await this.commissionVersion(countryId)).policy;
  }

  /** Barème d'annulation par le passager en vigueur (paliers selon les heures restantes avant le départ). */
  async cancellationPolicy(countryId?: string): Promise<CancellationPolicy> {
    return (await this.cancellationVersion(countryId)).policy;
  }

  /**
   * Règles figées par une réservation. Une réservation d'avant le versionnement n'a pas d'identifiant :
   * on prend alors la version qui était en vigueur à sa création, jamais celle du jour.
   */
  async commissionForBooking(bookingId: string): Promise<VersionedPolicy<CommissionPolicy>> {
    const b = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { createdAt: true, commissionVersion: true, trip: { select: { countryId: true } } },
    });
    if (!b) return this.commissionVersion();
    if (b.commissionVersion) return { id: b.commissionVersion.id, version: b.commissionVersion.version, effectiveFrom: b.commissionVersion.effectiveFrom, policy: this.commissionOf(b.commissionVersion) };
    return this.commissionVersion(b.trip.countryId, b.createdAt);
  }

  async cancellationForBooking(bookingId: string): Promise<VersionedPolicy<CancellationPolicy>> {
    const b = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { createdAt: true, cancellationVersion: true, trip: { select: { countryId: true } } },
    });
    if (!b) return this.cancellationVersion();
    if (b.cancellationVersion) return { id: b.cancellationVersion.id, version: b.cancellationVersion.version, effectiveFrom: b.cancellationVersion.effectiveFrom, policy: this.tiersOf(b.cancellationVersion.tiers) };
    return this.cancellationVersion(b.trip.countryId, b.createdAt);
  }

  /** Historique des versions d'un pays, de la plus récente à la plus ancienne. */
  commissionVersions(countryId: string = DEFAULT_COUNTRY_ID) {
    return this.prisma.commissionPolicyVersion.findMany({ where: { countryId }, orderBy: { version: 'desc' } });
  }

  cancellationVersions(countryId: string = DEFAULT_COUNTRY_ID) {
    return this.prisma.cancellationPolicyVersion.findMany({ where: { countryId }, orderBy: { version: 'desc' } });
  }

  /** Date d'effet d'une nouvelle version : jamais dans le passé, jamais avant une version déjà programmée. */
  private effectiveDate(requested: Date | undefined, latest: Date | undefined, now: Date): Date {
    const at = requested ?? now;
    if (Number.isNaN(at.getTime())) throw new BadRequestException("Date d'entrée en vigueur invalide");
    if (at.getTime() < now.getTime() - 60_000) throw new BadRequestException("La date d'entrée en vigueur ne peut pas être dans le passé");
    if (at.getTime() > now.getTime() + MAX_SCHEDULE_AHEAD_MS) throw new BadRequestException("La date d'entrée en vigueur ne peut pas dépasser un an");
    const effective = at.getTime() < now.getTime() ? now : at;
    if (latest && effective.getTime() < latest.getTime()) {
      throw new ConflictException(`Une version plus récente prend effet le ${latest.toISOString()} : la nouvelle ne peut pas la précéder`);
    }
    return effective;
  }

  /** Publie une nouvelle version de la commission : l'ancienne reste consultable et continue de s'appliquer aux réservations qui l'ont acceptée. */
  async publishCommission(countryId: string, policy: CommissionPolicy, o: PublishOptions = {}, now = new Date()) {
    const error = validateCommissionPolicy(policy);
    if (error) throw new BadRequestException(error);
    for (let attempt = 0; ; attempt++) {
      const latest = await this.prisma.commissionPolicyVersion.findFirst({ where: { countryId }, orderBy: { version: 'desc' } });
      const effectiveFrom = this.effectiveDate(o.effectiveFrom, latest?.effectiveFrom, now);
      try {
        return await this.prisma.commissionPolicyVersion.create({
          data: { countryId, version: (latest?.version ?? 0) + 1, mode: policy.mode, value: policy.value, chargedTo: policy.chargedTo, effectiveFrom, createdBy: o.adminId ?? null, reason: o.reason ?? null },
        });
      } catch (e) {
        // Des publications simultanées visent le même numéro : chacune reprend avec le suivant (au pire une perte par concurrente).
        if (attempt < MAX_PUBLISH_RETRIES && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
  }

  async publishCancellation(countryId: string, policy: CancellationPolicy, o: PublishOptions = {}, now = new Date()) {
    const error = validateCancellationPolicy(policy);
    if (error) throw new BadRequestException(error);
    for (let attempt = 0; ; attempt++) {
      const latest = await this.prisma.cancellationPolicyVersion.findFirst({ where: { countryId }, orderBy: { version: 'desc' } });
      const effectiveFrom = this.effectiveDate(o.effectiveFrom, latest?.effectiveFrom, now);
      try {
        return await this.prisma.cancellationPolicyVersion.create({
          data: { countryId, version: (latest?.version ?? 0) + 1, tiers: policy.tiers as unknown as Prisma.InputJsonValue, effectiveFrom, createdBy: o.adminId ?? null, reason: o.reason ?? null },
        });
      } catch (e) {
        if (attempt < MAX_PUBLISH_RETRIES && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
  }

  /** Délai (heures) entre la fin du trajet et le reversement au conducteur. */
  async payoutDelayHours(): Promise<number> {
    return Number(await this.raw<number>('payouts.delayHours', 24));
  }

  /** Interrupteur du paiement intégré : désactivé, toute réservation est directement transmise au conducteur. */
  async paymentsEnabled(countryId?: string): Promise<boolean> {
    return (await this.raw<unknown>('payments.enabled', true, countryId)) !== false;
  }

  /** Enregistre un réglage global, ou propre à un pays quand `countryId` est donné. */
  async set(key: string, value: unknown, countryId?: string) {
    // La commission et l'annulation ne s'écrasent pas : chaque changement ajoute une version.
    if (key === 'commission') {
      await this.publishCommission(countryId ?? DEFAULT_COUNTRY_ID, value as CommissionPolicy, { reason: 'Réglage direct' });
      return;
    }
    if (key === 'cancellation') {
      await this.publishCancellation(countryId ?? DEFAULT_COUNTRY_ID, value as CancellationPolicy, { reason: 'Réglage direct' });
      return;
    }
    if (countryId) {
      await this.prisma.countrySetting.upsert({
        where: { countryId_key: { countryId, key } },
        update: { value: value as never },
        create: { countryId, key, value: value as never },
      });
      this.cache.delete(`${countryId}:${key}`);
      return;
    }
    await this.prisma.setting.upsert({ where: { key }, update: { value: value as never }, create: { key, value: value as never } });
    // Un réglage global change aussi la valeur vue par les pays qui n'ont pas la leur : on vide tout le cache de cette clé.
    for (const k of [...this.cache.keys()]) if (k === key || k.endsWith(`:${key}`)) this.cache.delete(k);
  }

  /** Retire le réglage propre à un pays : il retombe sur la valeur globale. */
  async clearForCountry(key: string, countryId: string) {
    await this.prisma.countrySetting.deleteMany({ where: { countryId, key } });
    this.cache.delete(`${countryId}:${key}`);
  }
}

@Global()
@Module({ providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
