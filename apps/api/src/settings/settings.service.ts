import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AbuseThresholds, DEFAULT_THRESHOLDS } from '../abuse/abuse.rules';
import { DEFAULT_FARE_SETTINGS, FareSettings } from '../trips/fare';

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

  async set(key: string, value: unknown) {
    await this.prisma.setting.upsert({ where: { key }, update: { value: value as never }, create: { key, value: value as never } });
    this.cache.delete(key);
  }
}

@Global()
@Module({ providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
