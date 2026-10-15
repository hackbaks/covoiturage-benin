import { Controller, HttpCode, NotFoundException, Param, Post, Put, Req } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { PaymentProvider } from './provider';
import { ReconciliationService } from './reconciliation.service';

/**
 * Réception des webhooks de statut de l'opérateur. Route publique : l'authenticité est vérifiée par le connecteur
 * (signature horodatée ou jeton de rappel), puis chaque évènement n'est traité qu'une fois, et le statut est relu auprès
 * de l'opérateur avant toute écriture. Les réponses ne révèlent rien sur les paiements.
 */
@ApiTags('payments-webhooks')
@Controller('payments/webhooks')
export class PaymentsWebhookController {
  constructor(
    private readonly reconciliation: ReconciliationService,
    private readonly provider: PaymentProvider,
  ) {}

  @Post(':provider')
  @HttpCode(200)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  post(@Param('provider') name: string, @Req() req: RawBodyRequest<Request>) {
    return this.receive(name, req);
  }

  /** MTN rappelle en PUT ; les autres opérateurs en POST. */
  @Put(':provider')
  @HttpCode(200)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  put(@Param('provider') name: string, @Req() req: RawBodyRequest<Request>) {
    return this.receive(name, req);
  }

  private async receive(name: string, req: RawBodyRequest<Request>) {
    // Un webhook n'est accepté que pour le connecteur réellement actif.
    if (name !== this.provider.name) throw new NotFoundException();
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    const { result } = await this.reconciliation.handleWebhook({ headers: req.headers, rawBody, query: req.query, now: new Date() });
    return { received: true, result };
  }
}

type HeaderMap = Record<string, string | string[] | undefined>;
type QueryMap = Record<string, unknown>;
