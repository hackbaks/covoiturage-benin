import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { LegalText } from '@/lib/api-types';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { LegalView } from '@/components/legal/LegalView';
import { CheckRow } from '@/components/ui/CheckRow';
import { QueryView } from '@/components/ui/QueryView';

const text = (over: Partial<LegalText> = {}): LegalText => ({ document: 'TERMS', title: 'Conditions d’utilisation', version: '2026-11', paragraphs: ['Premier paragraphe.', '- une puce'], validated: false, ...over });

function render(texts: LegalText[] | undefined, document: string) {
  const qc = new QueryClient();
  if (texts) qc.setQueryData(['legal-texts'], texts);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <LegalView document={document} />
    </QueryClientProvider>,
  );
}

describe('Textes juridiques', () => {
  it('indique qu’un texte non validé est provisoire (jamais présenté comme validé)', () => {
    const html = render([text()], 'TERMS');
    expect(html).toContain('Version provisoire');
    expect(html).toContain('Conditions d’utilisation');
    expect(html).toContain('Version 2026-11');
  });

  it('n’affiche pas la bannière provisoire pour un texte validé', () => {
    expect(render([text({ validated: true })], 'TERMS')).not.toContain('Version provisoire');
  });

  it('transforme les puces et signale un texte qui évoque encore la participation plafonnée', () => {
    const html = render([text({ paragraphs: ['Le plafond de participation aux frais est de 500 FCFA.', '- une puce'] })], 'TERMS');
    expect(html).toContain('•');
    expect(html).toContain('À actualiser');
  });

  it('refuse un document inconnu, et signale un texte absent', () => {
    expect(render([text()], 'AUTRE')).toContain('Ce texte n’existe pas.');
    expect(render([text()], 'PRIVACY')).toContain('pas disponible pour le moment');
  });

  it('attend les données (chargement annoncé)', () => {
    expect(render(undefined, 'TERMS')).toContain('role="status"');
  });
});

describe('QueryView', () => {
  const view = (query: object) => renderToStaticMarkup(<QueryView query={query as never}>{(d: string) => <p>{d}</p>}</QueryView>);

  it('garde les données affichées quand un rafraîchissement échoue, en prévenant', () => {
    const html = view({ data: 'ancien', isError: true, isPending: false });
    expect(html).toContain('ancien');
    expect(html).toContain('Mise à jour impossible');
  });

  it('propose de réessayer après une erreur sans données', () => {
    const html = view({ data: undefined, isError: true, isPending: false, error: new Error('x'), isFetching: false, refetch: vi.fn() });
    expect(html).toContain('Réessayer');
    expect(html).toContain('role="alert"');
  });
});

describe('CheckRow', () => {
  it('affiche le ✓ et l’état coché, la case native porte l’annonce', () => {
    const on = renderToStaticMarkup(<CheckRow checked onChange={() => undefined}>J’accepte</CheckRow>);
    expect(on).toContain('checked');
    expect(on).toContain('✓');
    expect(on).toContain('J’accepte');
    expect(renderToStaticMarkup(<CheckRow checked={false} onChange={() => undefined}>J’accepte</CheckRow>)).not.toContain('✓');
  });
});
