import { AuthService } from './auth.service';

const cfg = (over: Record<string, unknown>) => ({ get: (k: string) => ({ JWT_REFRESH_SECRET: 'x'.repeat(32), OTP_MAX_REQUESTS_PER_HOUR: 5, OTP_TTL_SECONDS: 300, DEMO_OTP_PHONES: '+22901000001,+22901000002', ...over })[k] }) as never;

function build(over: Record<string, unknown>) {
  const create = jest.fn().mockResolvedValue({});
  const send = jest.fn().mockResolvedValue(undefined);
  const prisma = { otpRequest: { count: jest.fn().mockResolvedValue(0), create } } as never;
  const svc = new AuthService(prisma, {} as never, { send } as never, cfg(over));
  return { svc, create, send };
}

describe('code de connexion de démonstration', () => {
  it('compte de démonstration : code fixe, aucun SMS', async () => {
    const { svc, create, send } = build({ DEMO_MODE: true, DEMO_OTP_CODE: '123456' });
    await svc.requestOtp('+22901000002');
    expect(send).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledTimes(1);
    // le haché enregistré correspond au code fixe (le même calcul que la vérification)
    const hashOfFixed = (svc as unknown as { hash(v: string): string }).hash('+22901000002:123456');
    expect(create.mock.calls[0][0].data.codeHash).toBe(hashOfFixed);
  });

  it('autre numéro en démonstration : code aléatoire envoyé par SMS (jamais le code fixe)', async () => {
    const { svc, create, send } = build({ DEMO_MODE: true, DEMO_OTP_CODE: '123456' });
    await svc.requestOtp('+22997000000');
    expect(send).toHaveBeenCalledTimes(1);
    const hashOfFixed = (svc as unknown as { hash(v: string): string }).hash('+22997000000:123456');
    expect(create.mock.calls[0][0].data.codeHash).not.toBe(hashOfFixed);
  });

  it('DEMO_OTP_PHONES=* : tous les numéros se connectent avec le code fixe, sans SMS', async () => {
    const { svc, send } = build({ DEMO_MODE: true, DEMO_OTP_CODE: '123456', DEMO_OTP_PHONES: '*' });
    await svc.requestOtp('+22997123456');
    expect(send).not.toHaveBeenCalled();
  });

  it('hors DEMO_MODE, même avec « * » et un code fixe : code aléatoire par SMS', async () => {
    const { svc, send } = build({ DEMO_MODE: false, DEMO_OTP_CODE: '123456', DEMO_OTP_PHONES: '*' });
    await svc.requestOtp('+22997123456');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('hors DEMO_MODE, même avec un code fixe configuré : code aléatoire par SMS', async () => {
    const { svc, send } = build({ DEMO_MODE: false, DEMO_OTP_CODE: '123456' });
    await svc.requestOtp('+22901000002');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][1]).not.toContain('123456'.repeat(2));
  });

  it('DEMO_MODE sans code fixe : comportement normal', async () => {
    const { svc, send } = build({ DEMO_MODE: true });
    await svc.requestOtp('+22901000002');
    expect(send).toHaveBeenCalledTimes(1);
  });
});
