import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import type { Env } from '../config/env';
import { TripLifecycleService } from './trip-lifecycle.service';

/** Archive chaque heure les trajets terminés, annulés ou passés depuis longtemps. */
@Injectable()
export class TripArchiveJob {
  private readonly logger = new Logger(TripArchiveJob.name);

  constructor(
    private readonly lifecycle: TripLifecycleService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Interval(60 * 60_000)
  async tick() {
    if (!this.config.get('JOBS_ENABLED', { infer: true })) return;
    try {
      const n = await this.lifecycle.autoArchive();
      if (n) this.logger.log(`${n} trajet(s) archivé(s)`);
    } catch (e) {
      this.logger.error(`Archivage automatique : ${(e as Error).message}`);
    }
  }
}
