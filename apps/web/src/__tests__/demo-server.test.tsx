import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DemoLoginHint, DemoRibbon } from '@/components/DemoRibbon';
import { demoServer } from '@/lib/demo-server';

describe('serveur de démonstration', () => {
  it('demoServer : actif seulement avec DEMO_MODE, code seulement s’il a 6 chiffres', () => {
    expect(demoServer({})).toEqual({ on: false, code: null, anyNumber: false });
    expect(demoServer({ DEMO_MODE: 'false', DEMO_OTP_CODE: '123456' })).toEqual({ on: false, code: null, anyNumber: false });
    expect(demoServer({ DEMO_MODE: 'true' })).toEqual({ on: true, code: null, anyNumber: false });
    expect(demoServer({ DEMO_MODE: 'true', DEMO_OTP_CODE: '12ab' }).code).toBeNull();
    expect(demoServer({ DEMO_MODE: 'true', DEMO_OTP_CODE: '123456' })).toEqual({ on: true, code: '123456', anyNumber: false });
  });

  it('anyNumber : seulement avec DEMO_OTP_PHONES=* et un code', () => {
    expect(demoServer({ DEMO_MODE: 'true', DEMO_OTP_CODE: '123456', DEMO_OTP_PHONES: '*' }).anyNumber).toBe(true);
    expect(demoServer({ DEMO_MODE: 'true', DEMO_OTP_CODE: '123456', DEMO_OTP_PHONES: '+22901000002' }).anyNumber).toBe(false);
    expect(demoServer({ DEMO_MODE: 'true', DEMO_OTP_PHONES: '*' }).anyNumber).toBe(false);
    expect(renderToStaticMarkup(<DemoLoginHint env={{ DEMO_MODE: 'true', DEMO_OTP_CODE: '123456', DEMO_OTP_PHONES: '*' }} />)).toContain('Tout autre numéro');
  });

  it('le bandeau n’existe qu’en démonstration, avec un texte (jamais la couleur seule)', () => {
    expect(renderToStaticMarkup(<DemoRibbon env={{}} />)).toBe('');
    const html = renderToStaticMarkup(<DemoRibbon env={{ DEMO_MODE: 'true' }} />);
    expect(html).toContain('Démonstration');
    expect(html).toContain('simulés');
    expect(html).toContain('role="note"');
  });

  it('les comptes de test et le code ne s’affichent que sur un serveur de démonstration configuré', () => {
    expect(renderToStaticMarkup(<DemoLoginHint env={{}} />)).toBe('');
    expect(renderToStaticMarkup(<DemoLoginHint env={{ DEMO_MODE: 'true' }} />)).toBe('');
    const html = renderToStaticMarkup(<DemoLoginHint env={{ DEMO_MODE: 'true', DEMO_OTP_CODE: '654321' }} />);
    expect(html).toContain('654321');
    expect(html).toContain('+22901000002');
    expect(html).toContain('Awa');
    expect(html).toContain('Kofi');
    expect(html).not.toContain('+22901000003'); // le compte administrateur n'est pas proposé sur le site public
  });
});

describe('numéros de test affichés', () => {
  it('sont acceptés tels quels par le champ de connexion et correspondent aux comptes de seed:demo', async () => {
    const { normalizePhone } = await import('@/lib/phone');
    const { DEMO_ACCOUNTS } = await import('@/lib/demo-server');
    for (const a of DEMO_ACCOUNTS) {
      expect(normalizePhone(a.phone)).toBe(a.phone); // saisi tel quel (avec le +), le numéro n'est pas déformé
    }
    expect(DEMO_ACCOUNTS.map((a) => a.phone)).toEqual(['+22901000002', '+22901000001']);
  });
});
