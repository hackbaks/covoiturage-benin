import { BadRequestException, Controller, Headers, HttpCode, Logger, NotFoundException, Post, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import type { Env } from '../config/env';
import { transactionIdFromEvent, verifyWebhook, WebhookSignatureError } from './fedapay/fedapay-webhook';
import { PaymentsService } from './payments.service';

/**
 * Webhook FedaPay : `POST /api/v1/payments/webhooks/fedapay` (à déclarer dans le tableau de bord FedaPay, événements « transaction.* »).
 * La signature (X-FEDAPAY-SIGNATURE, HMAC-SHA256 avec le secret du point de terminaison) est vérifiée sur le corps brut avant tout.
 * Le contenu du webhook ne sert QU'À savoir quelle transaction relire : le statut qui fait foi est relu auprès de FedaPay.
 * Répond vite : 200 pour tout événement authentique (même inconnu ou déjà traité, FedaPay réessaie sinon), 400 pour une signature
 * invalide, 500 si le traitement échoue (FedaPay renverra l'événement : le rapprochement est idempotent).
 */
@ApiExcludeController()
@SkipThrottle()
@Controller('payments/webhooks')
export class PaymentsWebhookController {
  private readonly logger = new Logger(PaymentsWebhookController.name);

  constructor(
    private readonly payments: PaymentsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('fedapay')
  @HttpCode(200)
  async fedapay(@Req() req: RawBodyRequest<Request>, @Headers('x-fedapay-signature') signature: string | undefined) {
    if (this.config.get('PAYMENT_PROVIDER', { infer: true }) !== 'fedapay') throw new NotFoundException();
    const raw = req.rawBody;
    if (!raw) throw new BadRequestException('Corps absent');
    try {
      verifyWebhook(raw, signature, this.config.get('FEDAPAY_WEBHOOK_SECRET', { infer: true }) ?? '');
    } catch (e) {
      if (e instanceof WebhookSignatureError) {
        this.logger.warn(`Webhook FedaPay refusé : ${e.message}`);
        throw new BadRequestException('Signature invalide');
      }
      throw e;
    }
    let event: unknown;
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new BadRequestException('Corps illisible');
    }
    const transactionId = transactionIdFromEvent(event);
    if (!transactionId) return { received: true };
    const result = await this.payments.reconcileByProviderRef(transactionId);
    this.logger.log(`Webhook FedaPay : transaction ${transactionId} → ${result}`);
    return { received: true };
  }
}
