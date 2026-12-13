import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DemoLoginHint, DemoRibbon } from '@/components/DemoRibbon';
import { demoServer } from '../demo-server';

describe('console : serveur de démonstration', () => {
  it('actif seulement avec DEMO_MODE ; code seulement s’il a 6 chiffres', () => {
    expect(demoServer({})).toEqual({ on: false, code: null });
    expect(demoServer({ DEMO_MODE: 'true', DEMO_OTP_CODE: '123456' })).toEqual({ on: true, code: '123456' });
    expect(demoServer({ DEMO_MODE: 'true', DEMO_OTP_CODE: 'abc' }).code).toBeNull();
    expect(demoServer({ DEMO_MODE: 'false', DEMO_OTP_CODE: '123456' }).code).toBeNull();
  });
  it('bandeau et compte de test : seulement en démonstration', () => {
    expect(renderToStaticMarkup(<DemoRibbon env={{}} />)).toBe('');
    expect(renderToStaticMarkup(<DemoRibbon env={{ DEMO_MODE: 'true' }} />)).toContain('Démonstration');
    expect(renderToStaticMarkup(<DemoLoginHint env={{}} />)).toBe('');
    const hint = renderToStaticMarkup(<DemoLoginHint env={{ DEMO_MODE: 'true', DEMO_OTP_CODE: '123456' }} />);
    expect(hint).toContain('+22901000003');
    expect(hint).toContain('123456');
  });
});
