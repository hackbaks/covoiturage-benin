import { Logger } from '@nestjs/common';
import { EmailProvider, maskEmail } from './email.provider';

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export const RESEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

/**
 * Envoi d'e-mails par Resend (https://resend.com). Un échec lève une erreur : le centre de notifications réessaie la
 * livraison (voir NotificationsService.deliver). Ni l'adresse du destinataire ni le corps de la réponse ne sont journalisés
 * (seulement le code HTTP et l'adresse masquée).
 *
 * CONTRAT À VÉRIFIER AVEC LA DOCUMENTATION RESEND avant la mise en production : ce connecteur a été écrit sans accès à la
 * documentation (POST /emails, en-tête Authorization: Bearer, corps { from, to[], subject, text }). Le domaine d'expédition
 * (EMAIL_FROM) doit être vérifié chez Resend, sinon l'envoi est refusé.
 */
export class ResendEmailProvider extends EmailProvider {
  readonly name = 'resend';
  private readonly logger = new Logger('Email');

  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly doFetch: FetchLike = fetch as unknown as FetchLike,
    private readonly timeoutMs = TIMEOUT_MS,
  ) {
    super();
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.doFetch(RESEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: this.from, to: [to], subject, text }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Resend a refusé l'envoi (HTTP ${res.status})`);
      this.logger.log(`E-mail envoyé à ${maskEmail(to)} : ${subject}`);
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new Error(`Resend n'a pas répondu en ${this.timeoutMs} ms`);
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
}
