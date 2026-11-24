import { ArgumentsHost, Catch, HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BaseExceptionFilter } from '@nestjs/core';
import type { Env } from '../config/env';

type FetchLike = typeof fetch;

/** Efface ce qui ressemble à un numéro (6 chiffres ou plus d'affilée) ou à une adresse e-mail, et borne la longueur : une alerte ne doit contenir aucune donnée personnelle. */
export function sanitizeForAlert(text: string, max = 200): string {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '***@***')
    .replace(/\+?\d[\d\s().-]{4,}\d/g, '***')
    .replace(/\s+/g, ' ')
    .slice(0, max);
}

/**
 * Alertes d'erreurs serveur : envoie un message à un webhook (Slack, Discord, Mattermost, tout service acceptant du JSON `{text}`)
 * quand une requête échoue en 5xx. Désactivé tant que ALERT_WEBHOOK_URL est vide.
 * Limites : une même erreur (route + type) au plus toutes les 5 minutes, 20 alertes par heure au total, jamais de corps ni d'en-têtes ni d'identifiants.
 * Ne lève jamais d'exception : un webhook en panne ne doit pas aggraver une panne.
 */
@Injectable()
export class ErrorAlerts {
  private readonly logger = new Logger('ErrorAlerts');
  private readonly lastSent = new Map<string, number>();
  private sentThisHour: number[] = [];

  constructor(
    private readonly url: string | undefined,
    private readonly doFetch: FetchLike = fetch,
    private readonly now: () => number = Date.now,
    private readonly minIntervalMs = 300_000,
    private readonly maxPerHour = 20,
  ) {}

  get enabled(): boolean {
    return !!this.url;
  }

  report(input: { status: number; method: string; route: string; error: unknown }): boolean {
    if (!this.url) return false;
    const name = input.error instanceof Error ? input.error.name : typeof input.error;
    const key = `${input.method} ${input.route} ${name}`;
    const t = this.now();
    if (t - (this.lastSent.get(key) ?? -Infinity) < this.minIntervalMs) return false;
    this.sentThisHour = this.sentThisHour.filter((x) => t - x < 3_600_000);
    if (this.sentThisHour.length >= this.maxPerHour) return false;
    this.lastSent.set(key, t);
    this.sentThisHour.push(t);
    if (this.lastSent.size > 500) this.lastSent.clear();

    const message = input.error instanceof Error ? sanitizeForAlert(input.error.message) : '';
    const text = `Erreur ${input.status} sur ${input.method} ${input.route} : ${name}${message ? ` (${message})` : ''}`;
    void this.doFetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(5000) }).catch((e: Error) =>
      this.logger.warn(`Alerte non envoyée : ${sanitizeForAlert(e.message)}`),
    );
    return true;
  }
}

export const errorAlertsFactory = {
  provide: ErrorAlerts,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env, true>) => new ErrorAlerts(config.get('ALERT_WEBHOOK_URL', { infer: true })),
};

/** Filtre global : comportement Nest inchangé, plus une alerte pour toute réponse 5xx (route = modèle de chemin, sans identifiants). */
@Catch()
export class AlertingExceptionFilter extends BaseExceptionFilter {
  constructor(private readonly alerts: ErrorAlerts) {
    super();
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    if (status >= 500 && host.getType() === 'http') {
      const req = host.switchToHttp().getRequest<{ method?: string; route?: { path?: string }; path?: string }>();
      this.alerts.report({ status, method: req.method ?? '?', route: req.route?.path ?? '(inconnue)', error: exception });
    }
    super.catch(exception, host);
  }
}
