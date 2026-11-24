import { TWILIO_API_BASE, TwilioSmsProvider } from './twilio-sms.provider';

const SID = 'AC' + 'a'.repeat(32);
const ok = () => ({ ok: true, status: 201, json: async () => ({ sid: 'SM1', status: 'queued' }) });

describe('TwilioSmsProvider', () => {
  it('envoie en formulaire avec Basic (SID:jeton) et le numéro expéditeur', async () => {
    const http = jest.fn().mockResolvedValue(ok());
    await new TwilioSmsProvider(SID, 'jeton', { from: '+15005550006' }, http as never).send('+22901000001', 'Code 123456');
    const [url, init] = http.mock.calls[0];
    expect(url).toBe(`${TWILIO_API_BASE}/Accounts/${SID}/Messages.json`);
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from(`${SID}:jeton`).toString('base64')}`);
    const body = new URLSearchParams(init.body);
    expect(Object.fromEntries(body)).toEqual({ To: '+22901000001', Body: 'Code 123456', From: '+15005550006' });
  });

  it('utilise MessagingServiceSid plutôt que From quand un service de messagerie est configuré', async () => {
    const http = jest.fn().mockResolvedValue(ok());
    await new TwilioSmsProvider(SID, 'jeton', { messagingServiceSid: 'MG' + 'b'.repeat(32) }, http as never).send('+22901000001', 'Bonjour');
    const body = new URLSearchParams(http.mock.calls[0][1].body);
    expect(body.get('MessagingServiceSid')).toBe('MG' + 'b'.repeat(32));
    expect(body.has('From')).toBe(false);
  });

  it('encode correctement un texte avec accents, « + » et « & »', async () => {
    const http = jest.fn().mockResolvedValue(ok());
    await new TwilioSmsProvider(SID, 'j', { from: 'Covoiturage' }, http as never).send('+22901000001', 'Réservé & payé +1');
    expect(new URLSearchParams(http.mock.calls[0][1].body).get('Body')).toBe('Réservé & payé +1');
  });

  it("échoue en gardant le code Twilio mais sans divulguer le numéro, le code de connexion ni le message de Twilio", async () => {
    const http = jest.fn().mockResolvedValue({ ok: false, status: 400, json: async () => ({ code: 21211, message: "The 'To' number +22901000001 is not a valid phone number", status: 400 }) });
    const err = await new TwilioSmsProvider(SID, 'j', { from: 'Covoiturage' }, http as never).send('+22901000001', 'Code 123456').catch((e) => e);
    expect(err.message).toBe("Échec d'envoi du SMS (HTTP 400, code Twilio 21211)");
    expect(err.message).not.toMatch(/22901000001|123456|valid/);
  });

  it('échoue proprement quand la réponse d’erreur n’est pas du JSON', async () => {
    const http = jest.fn().mockResolvedValue({ ok: false, status: 503, json: async () => { throw new SyntaxError('x'); } });
    const err = await new TwilioSmsProvider(SID, 'j', { from: 'Covoiturage' }, http as never).send('+22901000001', 'x').catch((e) => e);
    expect(err.message).toBe("Échec d'envoi du SMS (HTTP 503)");
  });

  it('propage une coupure réseau (l’appelant décide de réessayer)', async () => {
    const http = jest.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(new TwilioSmsProvider(SID, 'j', { from: 'Covoiturage' }, http as never).send('+22901000001', 'x')).rejects.toThrow('fetch failed');
  });
});
