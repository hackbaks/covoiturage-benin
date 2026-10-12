import { Injectable } from '@nestjs/common';
import { SmsProvider } from './sms.provider';

type FetchLike = typeof fetch;

/**
 * Fournisseur SMS générique : envoie `{ to, from, text }` en JSON à l'URL de l'agrégateur, avec un jeton Bearer.
 *
 * Le contrat de l'agrégateur réellement choisi (corps, authentification) n'est pas connu : si le sien diffère,
 * seule cette classe est à adapter. Le numéro et le texte (qui contient le code) ne sont jamais écrits dans les journaux.
 */
@Injectable()
export class HttpSmsProvider extends SmsProvider {
  constructor(
    private readonly url: string,
    private readonly apiKey: string,
    private readonly sender: string,
    private readonly http: FetchLike = fetch,
  ) {
    super();
  }

  async send(phone: string, message: string): Promise<void> {
    const res = await this.http(this.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ to: phone, from: this.sender, text: message }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Échec d'envoi du SMS (HTTP ${res.status})`);
  }
}
