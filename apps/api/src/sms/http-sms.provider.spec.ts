import { HttpSmsProvider } from './http-sms.provider';

describe('HttpSmsProvider', () => {
  it('envoie le message en JSON avec le jeton', async () => {
    const http = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    await new HttpSmsProvider('https://sms.test/send', 'k', 'Covoit', http as never).send('+22901000001', 'Code 123456');
    const [url, init] = http.mock.calls[0];
    expect(url).toBe('https://sms.test/send');
    expect(init.headers.Authorization).toBe('Bearer k');
    expect(JSON.parse(init.body)).toEqual({ to: '+22901000001', from: 'Covoit', text: 'Code 123456' });
  });

  it("échoue sans divulguer le numéro ni le code quand l'agrégateur refuse", async () => {
    const http = jest.fn().mockResolvedValue({ ok: false, status: 502 });
    const err = await new HttpSmsProvider('https://sms.test/send', 'k', 'Covoit', http as never).send('+22901000001', 'Code 123456').catch((e) => e);
    expect(err.message).toBe("Échec d'envoi du SMS (HTTP 502)");
    expect(err.message).not.toMatch(/22901000001|123456/);
  });
});
