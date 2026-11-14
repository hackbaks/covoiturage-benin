import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LegalText, Me } from '@/lib/api-types';

const nav = vi.hoisted(() => ({ pathname: '/app', replace: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname, useRouter: () => ({ replace: nav.replace, push: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { OnboardingForm } from '@/components/onboarding/OnboardingForm';
import { OnboardingGate } from '@/components/onboarding/OnboardingGate';
import { checkOnboarding, isOnboardingPath } from '@/lib/onboarding';

const me = (over: Partial<Me> = {}): Me => ({ id: 'u1', phone: '+2290197000000', firstName: 'Awa', lastName: null, district: null, photoKey: null, consentAt: '2026-11-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z', ...over });
const text = (document: LegalText['document']): LegalText => ({ document, title: document, version: 'v1', paragraphs: [], validated: false });
const both = [text('TERMS'), text('PRIVACY'), text('DRIVER_CHARTER')];
const values = { firstName: 'Awa', lastName: '', district: '' };

function gate(user: Me | undefined, path: string) {
  nav.pathname = path;
  const qc = new QueryClient();
  if (user) qc.setQueryData(['me'], user);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <OnboardingGate>
        <p>contenu</p>
      </OnboardingGate>
    </QueryClientProvider>,
  );
}

describe('Contrôles de la première prise de contact (messages du mobile)', () => {
  it('exige le prénom, puis le consentement, puis les textes chargés', () => {
    expect(checkOnboarding({ ...values, firstName: ' ' }, true, both)).toEqual({ ok: false, error: 'Indique ton prénom.' });
    expect(checkOnboarding(values, false, both)).toEqual({ ok: false, error: 'Accepte les conditions et la politique de confidentialité pour continuer.' });
    expect(checkOnboarding(values, true, undefined)).toEqual({ ok: false, error: 'Les textes ne sont pas encore chargés. Réessaie dans un instant.' });
    expect(checkOnboarding(values, true, [text('TERMS')])).toMatchObject({ ok: false });
  });

  it('n’accepte que les conditions et la confidentialité (pas la charte du conducteur)', () => {
    const r = checkOnboarding(values, true, both);
    expect(r.ok && r.texts.map((t) => t.document)).toEqual(['TERMS', 'PRIVACY']);
    expect(r.ok && r.body).toEqual({ firstName: 'Awa', lastName: undefined, district: undefined });
  });

  it('autorise la lecture des textes pendant la première prise de contact', () => {
    expect(isOnboardingPath('/app/bienvenue')).toBe(true);
    expect(isOnboardingPath('/app/legal/TERMS')).toBe(true);
    expect(isOnboardingPath('/app/profil')).toBe(false);
    expect(isOnboardingPath('/app')).toBe(false);
  });
});

describe('Garde de la première prise de contact', () => {
  beforeEach(() => nav.replace.mockClear());

  it('n’affiche rien d’autre qu’un chargement tant que le profil est inconnu', () => {
    const html = gate(undefined, '/app/reservations');
    expect(html).not.toContain('contenu');
    expect(html).toContain('role="status"');
  });

  it('retient un profil incomplet hors de la première prise de contact', () => {
    expect(gate(me({ firstName: null }), '/app/reservations')).not.toContain('contenu');
    expect(gate(me({ consentAt: null }), '/app')).not.toContain('contenu');
  });

  it('laisse passer un profil incomplet sur la prise de contact et les textes, et un profil complet partout', () => {
    expect(gate(me({ firstName: null }), '/app/bienvenue')).toContain('contenu');
    expect(gate(me({ firstName: null }), '/app/legal/PRIVACY')).toContain('contenu');
    expect(gate(me(), '/app/reservations')).toContain('contenu');
  });
});

describe('Écran « Fais connaissance »', () => {
  it('reprend les textes du mobile', () => {
    const qc = new QueryClient();
    qc.setQueryData(['me'], me({ firstName: null }));
    const html = renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <OnboardingForm />
      </QueryClientProvider>,
    );
    for (const s of ['Fais connaissance', 'jamais ton numéro de téléphone', 'Nom (facultatif)', 'Quartier (facultatif)', 'Lire les conditions', 'Lire la politique de confidentialité', 'Je peux supprimer mon compte à tout moment', 'Continuer']) expect(html).toContain(s);
  });
});
