import { Global, Injectable, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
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
