import { Logger } from '@nestjs/common';
import { EmailOptions, EmailProvider, maskEmail } from './email.provider';

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export const RESEND_URL = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

/** Mention de désinscription ajoutée à chaque e-mail : l'e-mail est facultatif et se coupe depuis l'application. */
export const EMAIL_FOOTER = "\n\n--\nVous recevez cet e-mail parce que vous l'avez activé. Pour ne plus en recevoir : application YENAWA, Profil > Notifications > Préférences > E-mail.";

/**
 * Envoi d'e-mails par Resend (https://resend.com). Un échec lève une erreur : le centre de notifications réessaie la
 * livraison (voir NotificationsService.deliver). Ni l'adresse du destinataire ni le corps de la réponse ne sont journalisés
 * (seulement le code HTTP et l'adresse masquée).
 *
 * Contrat relu dans la documentation Resend (api-reference : send-email, introduction, errors) :
 * - POST https://api.resend.com/emails, `Authorization: Bearer re_…`, corps { from, to[], subject, text } ;
 * - `User-Agent` OBLIGATOIRE (sans lui : 403) ;
 * - `Idempotency-Key` (1 à 256 caractères, valable 24 h) : un réessai ne duplique pas l'e-mail ;
 * - 200 = succès ; 429 = limite de 10 requêtes/s par équipe ; 403 « domaine non vérifié » si EMAIL_FROM n'est pas d'un domaine vérifié.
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

  async send(to: string, subject: string, text: string, idempotencyKey?: string, options?: EmailOptions): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await this.doFetch(RESEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          'User-Agent': 'covoiturage-benin-api',
          // Valide : 1 à 256 caractères. Au-delà, on n'envoie pas d'en-tête plutôt que de faire refuser l'e-mail.
          ...(idempotencyKey && idempotencyKey.length <= 256 ? { 'Idempotency-Key': idempotencyKey } : {}),
        },
        body: JSON.stringify({ from: this.from, to: [to], subject, text: options?.unsubscribeFooter === false ? text : `${text}${EMAIL_FOOTER}` }),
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
