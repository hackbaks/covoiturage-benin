import { Injectable, Logger } from '@nestjs/common';
import { SmsProvider } from './sms.provider';

type FetchLike = typeof fetch;

export const TWILIO_API_BASE = 'https://api.twilio.com/2010-04-01';

/** Expéditeur d'un SMS Twilio : un service de messagerie (recommandé) ou un numéro / identifiant alphanumérique. */
export type TwilioSender = { messagingServiceSid: string; from?: undefined } | { from: string; messagingServiceSid?: undefined };

/**
 * Envoi de SMS par Twilio (API Programmable Messaging, `POST /Accounts/{sid}/Messages.json`).
 *
 * Authentification HTTP Basic (SID du compte, jeton d'authentification), corps `application/x-www-form-urlencoded`.
 * Succès : HTTP 201. Échec : HTTP 4xx/5xx avec un JSON `{ code, message, status }`.
 * Le numéro de téléphone et le texte (qui contient le code de connexion) ne sont jamais écrits dans les journaux ni dans les erreurs,
 * y compris le champ `message` renvoyé par Twilio, qui peut reprendre le numéro : seuls le statut HTTP et le code d'erreur Twilio sont conservés.
 */
@Injectable()
export class TwilioSmsProvider extends SmsProvider {
  private readonly logger = new Logger('TwilioSms');

  constructor(
    private readonly accountSid: string,
    private readonly authToken: string,
    private readonly sender: TwilioSender,
    private readonly http: FetchLike = fetch,
    private readonly timeoutMs = 10_000,
  ) {
    super();
  }

  async send(phone: string, message: string): Promise<void> {
    const form = new URLSearchParams({ To: phone, Body: message });
    if ('messagingServiceSid' in this.sender && this.sender.messagingServiceSid) form.set('MessagingServiceSid', this.sender.messagingServiceSid);
    else if ('from' in this.sender && this.sender.from) form.set('From', this.sender.from);

    const res = await this.http(`${TWILIO_API_BASE}/Accounts/${encodeURIComponent(this.accountSid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (res.status === 201 || res.ok) return;

    const code = await twilioErrorCode(res);
    this.logger.warn(`Twilio a refusé un SMS (HTTP ${res.status}${code ? `, code ${code}` : ''})`);
    throw new Error(`Échec d'envoi du SMS (HTTP ${res.status}${code ? `, code Twilio ${code}` : ''})`);
  }
}

/** Code d'erreur Twilio (nombre) lu dans la réponse ; `null` si la réponse n'est pas du JSON attendu. */
async function twilioErrorCode(res: Response): Promise<number | null> {
  try {
    const body = (await res.json()) as { code?: unknown };
    return typeof body.code === 'number' ? body.code : null;
  } catch {
    return null;
  }
}
