import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Vivacité : le processus répond. Ne dépend de rien (un redémarrage ne réparerait pas une base absente). */
  @Get('live')
  live() {
    return { status: 'ok' };
  }

  /** Disponibilité : renvoie 503 si la base est injoignable, pour que l'orchestrateur retire l'instance du trafic. */
  @Get('ready')
  async ready() {
    if (!(await this.databaseUp())) throw new ServiceUnavailableException({ status: 'unavailable', database: 'down' });
    return { status: 'ok', database: 'up' };
  }

  /** Compatibilité : état détaillé, toujours en 200. */
  @Get()
  async check() {
    const database = (await this.databaseUp()) ? 'up' : 'down';
    // `demo: true` seulement sur un serveur de démonstration : permet à l'application et aux scripts de le savoir sans rien deviner.
    return { status: database === 'up' ? 'ok' : 'degraded', database, time: new Date().toISOString(), ...(this.config.get('DEMO_MODE', { infer: true }) ? { demo: true } : {}) };
  }

  private async databaseUp(): Promise<boolean> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
