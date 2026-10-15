import { bodyFingerprint, callbackToken, checkCallbackToken, checkWebhookSignature, signWebhook, WEBHOOK_TOLERANCE_SECONDS } from './webhook-signature';

const secret = 's'.repeat(32);
const body = Buffer.from(JSON.stringify({ eventId: 'e1', reference: 'p1', kind: 'charge' }));
const now = new Date('2026-10-15T10:00:00Z');
const t = Math.floor(now.getTime() / 1000);

describe('signature des webhooks', () => {
  it('accepte une signature valide et récente', () => {
    expect(checkWebhookSignature(secret, signWebhook(secret, t, body), body, now)).toEqual({ ok: true, timestamp: t });
  });

  it('refuse un corps modifié, un autre secret, un en-tête absent ou mal formé', () => {
    const header = signWebhook(secret, t, body);
    expect(checkWebhookSignature(secret, header, Buffer.from('{"eventId":"e2"}'), now)).toMatchObject({ ok: false, reason: 'Signature invalide' });
    expect(checkWebhookSignature('x'.repeat(32), header, body, now)).toMatchObject({ ok: false });
    expect(checkWebhookSignature(secret, undefined, body, now)).toMatchObject({ ok: false, reason: 'Signature absente' });
    expect(checkWebhookSignature(secret, 'n’importe quoi', body, now)).toMatchObject({ ok: false });
    expect(checkWebhookSignature(secret, `t=${t},v1=abc`, body, now)).toMatchObject({ ok: false });
  });

  it('refuse un rejeu : évènement trop ancien ou horodaté dans le futur', () => {
    const old = t - WEBHOOK_TOLERANCE_SECONDS - 1;
    expect(checkWebhookSignature(secret, signWebhook(secret, old, body), body, now)).toMatchObject({ ok: false });
    const future = t + WEBHOOK_TOLERANCE_SECONDS + 1;
    expect(checkWebhookSignature(secret, signWebhook(secret, future, body), body, now)).toMatchObject({ ok: false });
    expect(checkWebhookSignature(secret, signWebhook(secret, t - WEBHOOK_TOLERANCE_SECONDS, body), body, now)).toMatchObject({ ok: true });
  });

  it('jeton de rappel : propre au connecteur et comparé strictement', () => {
    const token = callbackToken(secret, 'mtn');
    expect(checkCallbackToken(secret, 'mtn', token)).toBe(true);
    expect(checkCallbackToken(secret, 'moov', token)).toBe(false);
    expect(checkCallbackToken(secret, 'mtn', token.slice(1))).toBe(false);
    expect(checkCallbackToken(secret, 'mtn', undefined)).toBe(false);
    expect(checkCallbackToken(secret, 'mtn', ['x'])).toBe(false);
  });

  it('empreinte de corps stable', () => {
    expect(bodyFingerprint(body)).toBe(bodyFingerprint(Buffer.from(body)));
    expect(bodyFingerprint(body)).not.toBe(bodyFingerprint(Buffer.from('autre')));
  });
});
