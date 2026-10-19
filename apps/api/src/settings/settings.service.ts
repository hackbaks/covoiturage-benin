import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AbuseThresholds, DEFAULT_THRESHOLDS } from '../abuse/abuse.rules';
import { DEFAULT_FARE_SETTINGS, FareSettings } from '../trips/fare';
import { CancellationPolicy, CommissionPolicy, DEFAULT_CANCELLATION, DEFAULT_COMMISSION } from '../payments/money';

const TTL_MS = 60_000;

/** Paramètres métier modifiables depuis le back-office (table `Setting`), avec valeurs par défaut. */
@Injectable()
export class SettingsService {
  private cache = new Map<string, { value: unknown; expires: number }>();

  constructor(private readonly prisma: PrismaService) {}

  private async raw<T>(key: string, fallback: T): Promise<T> {
    const hit = this.cache.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    const row = await this.prisma.setting.findUnique({ where: { key } });
    const value = (row?.value as T | undefined) ?? fallback;
    this.cache.set(key, { value, expires: Date.now() + TTL_MS });
    return value;
  }

  async fare(): Promise<FareSettings> {
    return { ...DEFAULT_FARE_SETTINGS, ...(await this.raw<Partial<FareSettings>>('fare', {})) };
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
  async bookingResponseHours(): Promise<number> {
    return Number(await this.raw<number>('booking.responseHours', 12));
  }

  /** Nombre maximal de trajets qu'un conducteur peut publier sur 24 h (anti-détournement en taxi). */
  async maxTripsPer24h(): Promise<number> {
    return Number(await this.raw<number>('limits.tripsPer24h', 6));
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
  async vehiclesRequireVerified(): Promise<boolean> {
    return (await this.raw<unknown>('vehicles.requireVerified', false)) === true;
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

  /**
   * TVA (%) comprise dans la commission, figée au débit. 0 : plateforme non assujettie (à fixer avec l'expert-comptable,
   * jamais présumé). Par exemple 18 : une commission de 118 FCFA contient 18 FCFA de TVA.
   */
  async commissionVatPct(): Promise<number> {
    return Math.max(0, Number(await this.raw<number>('payments.vatPct', 0)));
  }

  /** Estimation (%) des frais de l'opérateur sur chaque débit, à la charge de la plateforme et figée au débit. */
  async operatorFeePct(): Promise<number> {
    return Math.max(0, Number(await this.raw<number>('payments.operatorFeePct', 0)));
  }

  /** Interrupteur du paiement intégré : désactivé, toute réservation est directement transmise au conducteur. */
  async paymentsEnabled(): Promise<boolean> {
    return (await this.raw<unknown>('payments.enabled', true)) !== false;
  }

  /** Plafonds du gel automatique des fonds par un signalement, et seuil d'alerte de l'équipe (gels cumulés sur 30 jours). */
  async incidentFreezeLimits(): Promise<{ maxOpenPerAuthor: number; maxPerDriver30d: number; driverAlertAt: number }> {
    const [maxOpenPerAuthor, maxPerDriver30d, driverAlertAt] = await Promise.all([
      this.raw<number>('safety.freeze.maxOpenPerAuthor', 2),
      this.raw<number>('safety.freeze.maxPerDriver30d', 5),
      this.raw<number>('safety.freeze.driverAlertAt', 3),
    ]);
    return { maxOpenPerAuthor: Number(maxOpenPerAuthor), maxPerDriver30d: Number(maxPerDriver30d), driverAlertAt: Number(driverAlertAt) };
  }

  /** Nombre maximal de brouillons de trajet par conducteur. */
  async maxTripDrafts(): Promise<number> {
    return Number(await this.raw<number>('limits.tripDrafts', 20));
  }

  /** Appels d'itinéraire facturés (hors cache) autorisés par utilisateur et par jour. */
  async dailyRouteQuota(): Promise<number> {
    return Number(await this.raw<number>('limits.routeLookupsPerDay', 60));
  }

  /** Alertes SOS prises en compte par utilisateur et par heure (les doubles appuis sont déjà regroupés). */
  async maxEmergenciesPerHour(): Promise<number> {
    return Number(await this.raw<number>('limits.emergenciesPerHour', 5));
  }

  /** Messages qu'un auteur peut ajouter à un même dossier d'incident. */
  async maxIncidentMessagesPerAuthor(): Promise<number> {
    return Number(await this.raw<number>('limits.incidentMessagesPerReport', 50));
  }

  /** SMS libres (destinataires) qu'un administrateur peut envoyer par jour. */
  async maxAdminSmsPerDay(): Promise<number> {
    return Number(await this.raw<number>('limits.adminSmsPerDay', 50));
  }

  async set(key: string, value: unknown) {
    await this.prisma.setting.upsert({ where: { key }, update: { value: value as never }, create: { key, value: value as never } });
    this.cache.delete(key);
  }
}

@Global()
@Module({ providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
