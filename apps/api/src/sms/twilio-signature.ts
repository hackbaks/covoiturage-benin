import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Signature des appels entrants de Twilio : HMAC-SHA1 (clé = jeton d'authentification) de « adresse complète + paramètres triés par nom,
 * chacun écrit nom puis valeur », en base64, dans l'en-tête X-Twilio-Signature. Comparaison à temps constant.
 */
export function twilioSignature(authToken: string, url: string, params: Record<string, string>): string {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, k) => acc + k + params[k], url);
  return createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
}

export function isValidTwilioSignature(authToken: string, url: string, params: Record<string, string>, header: string | undefined): boolean {
  if (!header) return false;
  const expected = Buffer.from(twilioSignature(authToken, url, params));
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const STOP = new Set(['STOP', 'STOPALL', 'UNSUBSCRIBE', 'CANCEL', 'END', 'QUIT', 'ARRET', 'ARRÊT']);
const START = new Set(['START', 'YES', 'UNSTOP', 'OUI']);
const HELP = new Set(['HELP', 'AIDE', 'INFO']);

export type SmsKeyword = 'stop' | 'start' | 'help' | null;

/** Mot-clé d'un SMS reçu (le message entier doit être le mot, sans tenir compte de la casse ni des espaces). */
export function smsKeyword(body: string | undefined): SmsKeyword {
  const w = (body ?? '').trim().toUpperCase();
  if (STOP.has(w)) return 'stop';
  if (START.has(w)) return 'start';
  if (HELP.has(w)) return 'help';
  return null;
}
