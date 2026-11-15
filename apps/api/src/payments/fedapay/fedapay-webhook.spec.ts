import { createHmac } from 'node:crypto';
import { transactionIdFromEvent, verifyWebhook, WebhookSignatureError } from './fedapay-webhook';

const SECRET = 'wh_sandbox_secret_for_tests';
const PAYLOAD = '{"id":"evt_1","name":"transaction.approved","entity":{"id":12345,"status":"approved"}}';
const TS = 1763200000;
/** Calculée avec `openssl dgst -sha256 -hmac` sur « <horodatage>.<corps> » : implémentation indépendante de la nôtre, selon l'algorithme du SDK officiel. */
const OPENSSL_SIGNATURE = '16723077e65af05f90e52083e7012fea6114427086483a534281b0bc01f75869';
const sign = (ts: number, body: string, secret = SECRET) => createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
const now = (offsetSeconds = 0) => (TS + offsetSeconds) * 1000;

describe('verifyWebhook', () => {
  it('accepte la signature calculée par openssl (vecteur indépendant)', () => {
    expect(sign(TS, PAYLOAD)).toBe(OPENSSL_SIGNATURE);
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now(10))).not.toThrow();
  });

  it('accepte un corps reçu en octets', () => {
    expect(() => verifyWebhook(Buffer.from(PAYLOAD, 'utf8'), `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now())).not.toThrow();
  });

  it('refuse un corps modifié, même d’un seul caractère', () => {
    expect(() => verifyWebhook(PAYLOAD.replace('approved', 'approvee'), `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now())).toThrow('Signature invalide');
    expect(() => verifyWebhook(`${PAYLOAD} `, `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now())).toThrow(WebhookSignatureError);
  });

  it('refuse un JSON re-sérialisé (le corps brut seul fait foi)', () => {
    const reserialized = JSON.stringify(JSON.parse(PAYLOAD), null, 2);
    expect(() => verifyWebhook(reserialized, `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now())).toThrow('Signature invalide');
  });

  it('refuse un mauvais secret et un horodatage modifié', () => {
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=${OPENSSL_SIGNATURE}`, 'wh_autre', now())).toThrow('Signature invalide');
    expect(() => verifyWebhook(PAYLOAD, `t=${TS + 1},s=${OPENSSL_SIGNATURE}`, SECRET, now())).toThrow('Signature invalide');
  });

  it('refuse un webhook trop ancien (rejeu) mais accepte à la limite de la tolérance', () => {
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now(301))).toThrow('hors tolérance');
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now(300))).not.toThrow();
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=${OPENSSL_SIGNATURE}`, SECRET, now(100_000), 0)).not.toThrow(); // tolérance désactivée
  });

  it('accepte plusieurs signatures dès que l’une est valide', () => {
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=${'0'.repeat(64)},s=${OPENSSL_SIGNATURE}`, SECRET, now())).not.toThrow();
  });

  it('refuse les en-têtes absents ou mal formés et un secret vide', () => {
    for (const header of [undefined, '', 'n’importe quoi', `s=${OPENSSL_SIGNATURE}`, `t=${TS}`, `t=abc,s=${OPENSSL_SIGNATURE}`, `t=${TS},v1=${OPENSSL_SIGNATURE}`]) {
      expect(() => verifyWebhook(PAYLOAD, header, SECRET, now())).toThrow(WebhookSignatureError);
    }
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=${OPENSSL_SIGNATURE}`, '', now())).toThrow('Secret de webhook non configuré');
  });

  it('refuse une signature de longueur différente sans lever d’autre erreur que la nôtre', () => {
    expect(() => verifyWebhook(PAYLOAD, `t=${TS},s=abc`, SECRET, now())).toThrow(WebhookSignatureError);
  });
});

describe('transactionIdFromEvent', () => {
  it('lit l’identifiant de la transaction concernée', () => {
    expect(transactionIdFromEvent({ name: 'transaction.approved', entity: { id: 12345 } })).toBe('12345');
    expect(transactionIdFromEvent({ type: 'transaction.declined', object_id: 7 })).toBe('7');
    expect(transactionIdFromEvent({ name: 'transaction.updated', entity: { transaction: { id: '99' } } })).toBe('99');
  });

  it('ignore les autres événements et les formes inattendues', () => {
    expect(transactionIdFromEvent({ name: 'customer.created', entity: { id: 1 } })).toBeNull();
    expect(transactionIdFromEvent({ name: 'transaction.approved', entity: { id: 'abc' } })).toBeNull();
    expect(transactionIdFromEvent({ name: 'transaction.approved' })).toBeNull();
    expect(transactionIdFromEvent(null)).toBeNull();
    expect(transactionIdFromEvent('texte')).toBeNull();
  });
});
