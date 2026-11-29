import { Body, Controller, Headers, HttpCode, Post, Res, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { isValidTwilioSignature, smsKeyword } from './twilio-signature';

const xml = (text: string) => `<?xml version="1.0" encoding="UTF-8"?><Response>${text ? `<Message>${text.replace(/[<>&]/g, '')}</Message>` : ''}</Response>`;

/**
 * SMS entrants de Twilio (à déclarer dans la console Twilio : « A message comes in » → POST https://<api>/api/v1/sms/twilio/inbound).
 * STOP désactive les SMS de notification de la personne, START les réactive. Les codes de connexion (SMS de sécurité) ne sont pas concernés.
 * L'appel doit porter une signature Twilio valide : sans jeton configuré ou avec une mauvaise signature, 401.
 */
@ApiExcludeController()
@Controller('sms/twilio')
export class TwilioInboundController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Post('inbound')
  @HttpCode(200)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async inbound(@Body() body: Record<string, string>, @Headers('x-twilio-signature') signature: string | undefined, @Res({ passthrough: true }) res: Response) {
    const token = this.config.get('TWILIO_AUTH_TOKEN', { infer: true });
    const url = `${this.config.get('PUBLIC_BASE_URL', { infer: true }).replace(/\/$/, '')}/api/v1/sms/twilio/inbound`;
    const params = Object.fromEntries(Object.entries(body ?? {}).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
    if (!token || !isValidTwilioSignature(token, url, params, signature)) throw new UnauthorizedException();

    res.type('text/xml');
    const keyword = smsKeyword(params.Body);
    if (keyword === 'help') return xml('YENAWA : pour ne plus recevoir de SMS, répondez STOP. Pour les réactiver, répondez START.');
    if (keyword === null || !params.From) return xml('');
    const user = await this.prisma.user.findUnique({ where: { phone: params.From }, select: { id: true } });
    if (user) {
      const allowSms = keyword === 'start';
      await this.prisma.userPreference.upsert({ where: { userId: user.id }, create: { userId: user.id, allowSms }, update: { allowSms } });
    }
    return xml(keyword === 'stop' ? 'Vous ne recevrez plus de SMS de YENAWA. Répondez START pour les réactiver.' : 'Les SMS de YENAWA sont réactivés.');
  }
}
