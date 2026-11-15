import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { IdentityStatusView } from '@/lib/api-types';
import { isOwnerView, statusOf } from '@/lib/identity';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/identite/page';
import { Identity } from '@/components/trust/Identity';

const view = (over: Partial<IdentityStatusView> = {}): IdentityStatusView => ({ status: 'NONE', verified: false, verifiedAt: null, rejectionReason: null, submittedAt: null, ...over });
const render = (v: IdentityStatusView | { verified: boolean }) => {
  const qc = new QueryClient();
  qc.setQueryData(['me'], { id: 'u1' });
  qc.setQueryData(['identity-status', 'u1'], v);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><Identity /></QueryClientProvider>);
};

describe('Vérification d’identité', () => {
  it('non vérifiée : propose de déposer une pièce', () => {
    const html = render(view());
    for (const s of ['Non vérifiée', 'Déposer une pièce', 'Carte nationale', 'Passeport', 'Autre pièce officielle', 'Prendre une photo', 'Choisir une image', 'JPEG ou PNG, 5 Mo maximum', 'vu uniquement par l’équipe de vérification']) expect(html).toContain(s);
  });

  it('en cours : annonce l’examen, sans formulaire', () => {
    const html = render(view({ status: 'PENDING' }));
    expect(html).toContain('en cours d’examen');
    expect(html).not.toContain('Déposer une pièce');
  });

  it('vérifiée : badge et date, sans formulaire', () => {
    const html = render(view({ status: 'VERIFIED', verified: true, verifiedAt: '2030-01-05T10:00:00.000Z' }));
    expect(html).toContain('Identité vérifiée');
    expect(html).toContain('depuis le');
    expect(html).not.toContain('Déposer une pièce');
  });

  it('refusée : affiche le motif et permet un nouveau dépôt', () => {
    const html = render(view({ status: 'REJECTED', rejectionReason: 'Photo floue' }));
    expect(html).toContain('Photo floue');
    expect(html).toContain('Tu peux déposer un nouveau document.');
    expect(html).toContain('Déposer une pièce');
  });

  it('vue publique : seulement vérifié ou non', () => {
    expect(isOwnerView({ verified: true })).toBe(false);
    expect(statusOf({ verified: true })).toBe('VERIFIED');
    expect(statusOf({ verified: false })).toBe('NONE');
    expect(statusOf(view({ status: 'PENDING' }))).toBe('PENDING');
  });

  it('la page existe et se rend', () => {
    expect(pageExists('/app/identite')).toBe(true);
    expect(Page()).toBeTruthy();
  });
});
