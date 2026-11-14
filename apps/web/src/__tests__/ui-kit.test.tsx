import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { Banner, Badge, Body, Card, Divider, Empty, H1, H2, Loading, Row, Screen } from '@/components/ui/kit';
import { Button, ButtonLink, Chips, TextField } from '@/components/ui/controls';

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe('Kit d’interface (jumeau du mobile)', () => {
  it('les titres et le texte utilisent les classes du kit', () => {
    expect(html(<H1>Bonjour</H1>)).toBe('<h1 class="ui-h1">Bonjour</h1>');
    expect(html(<H2>Titre</H2>)).toContain('ui-h2');
    expect(html(<Body muted small reading>x</Body>)).toContain('ui-body ui-body--muted ui-body--small ui-body--reading');
  });

  it('un statut porte une teinte et un libellé', () => {
    const b = html(<Badge text="Confirmée" tone="good" />);
    expect(b).toContain('ui-badge--good');
    expect(b).toContain('Confirmée');
    expect(html(<Banner>Erreur</Banner>)).toMatch(/role="alert"[^>]*>Erreur|class="ui-banner ui-banner--bad"[^>]*role="alert"/);
  });

  it('les blocs de mise en page se rendent', () => {
    expect(html(<Card>c</Card>)).toContain('ui-card');
    expect(html(<Screen>s</Screen>)).toContain('ui-screen');
    expect(html(<Row wrap>r</Row>)).toContain('ui-row ui-row--wrap');
    expect(html(<Divider />)).toContain('ui-divider');
    expect(html(<Empty title="Rien" text="Aucun trajet" />)).toContain('Aucun trajet');
    expect(html(<Loading />)).toContain('role="status"');
  });

  it('un bouton désactivé ou en chargement n’est pas cliquable, le chargement annonce son état', () => {
    expect(html(<Button title="Valider" disabled />)).toContain('disabled');
    const loading = html(<Button title="Valider" loading />);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('disabled');
    expect(loading).toContain('Valider');
    expect(html(<Button title="Ok" variant="danger" />)).toContain('ui-button--danger');
    expect(html(<ButtonLink href="/app" title="Retour" variant="outline" />)).toContain('href="/app"');
  });

  it('un champ a un libellé visible relié à la saisie, et annonce son erreur', () => {
    const ok = html(<TextField label="Numéro" hint="Exemple" />);
    expect(ok).toMatch(/<label for="([^"]+)"[^>]*>Numéro<\/label><input[^>]*id="\1"/);
    expect(ok).toContain('Exemple');
    const bad = html(<TextField label="Numéro" error="Invalide" />);
    expect(bad).toContain('aria-invalid="true"');
    expect(bad).toContain('role="alert"');
    expect(bad).not.toContain('class="ui-field__hint"');
  });

  it('les puces indiquent la sélection (radio ou cases)', () => {
    const opts = [{ value: 1, label: '1' }, { value: 2, label: '2' }];
    const radio = html(<Chips options={opts} value={2} onChange={() => undefined} label="Places" />);
    expect(radio).toContain('role="radiogroup"');
    expect(radio.match(/aria-checked="true"/g)).toHaveLength(1);
    const multi = html(<Chips options={opts} value={[1, 2]} multiple onChange={() => undefined} />);
    expect(multi.match(/aria-checked="true"/g)).toHaveLength(2);
    expect(multi).toContain('role="checkbox"');
  });
});

describe('Feuilles de style de l’espace connecté', () => {
  const dir = path.resolve(__dirname, '../app/app');
  const theme = readFileSync(path.resolve(__dirname, '../../../../packages/design-system/src/theme.css'), 'utf8');
  const defined = new Set([...theme.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]));

  for (const file of ['ui.css', 'app.css']) {
    it(`${file} n’utilise que des variables définies par le design system`, () => {
      const css = readFileSync(path.join(dir, file), 'utf8');
      const used = [...css.matchAll(/var\((--[a-z0-9-]+)/g)].map((m) => m[1]);
      expect(used.length).toBeGreaterThan(10);
      expect(used.filter((v) => !defined.has(v))).toEqual([]);
    });

    it(`${file} n’a ni couleur écrite en dur, ni ombre, ni dégradé`, () => {
      const css = readFileSync(path.join(dir, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
      expect(css).not.toMatch(/gradient|backdrop-filter/);
      expect(css).not.toMatch(/box-shadow\s*:\s*(?!none)/);
    });
  }
});
