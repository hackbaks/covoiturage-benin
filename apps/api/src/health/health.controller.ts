import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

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
    return { status: database === 'up' ? 'ok' : 'degraded', database, time: new Date().toISOString() };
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
