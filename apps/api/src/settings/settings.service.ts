import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AbuseThresholds, DEFAULT_THRESHOLDS } from '../abuse/abuse.rules';
import { DEFAULT_FARE_SETTINGS, FareSettings } from '../trips/fare';
import { DEFAULT_CORRIDOR_RADIUS_KM } from '../countries/countries.constants';
import { CancellationPolicy, CommissionPolicy, DEFAULT_CANCELLATION, DEFAULT_COMMISSION } from '../payments/money';

const TTL_MS = 60_000;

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

  async fare(countryId?: string): Promise<FareSettings> {
    return { ...DEFAULT_FARE_SETTINGS, ...(await this.raw<Partial<FareSettings>>('fare', {}, countryId)) };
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
    return Number(await this.raw<number>('booking.responseHours', 12, countryId));
  }

  /** Nombre maximal de trajets qu'un conducteur peut publier sur 24 h (anti-détournement en taxi). */
  async maxTripsPer24h(countryId?: string): Promise<number> {
    return Number(await this.raw<number>('limits.tripsPer24h', 6, countryId));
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

  /** Commission de la plateforme (pourcentage ou montant fixe, à la charge du conducteur ou du passager). */
  async commission(): Promise<CommissionPolicy> {
    return { ...DEFAULT_COMMISSION, ...(await this.raw<Partial<CommissionPolicy>>('commission', {})) };
  }

  /** Barème d'annulation par le passager (paliers selon les heures restantes avant le départ). */
  async cancellationPolicy(): Promise<CancellationPolicy> {
    const stored = await this.raw<Partial<CancellationPolicy>>('cancellation', {});
    return { tiers: stored.tiers?.length ? stored.tiers : DEFAULT_CANCELLATION.tiers };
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
