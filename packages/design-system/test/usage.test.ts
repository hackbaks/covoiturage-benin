import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { violations } from '../../../.claude/hooks/patterns.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const rel = (...p: string[]) => path.join(root, ...p);

/** Fichiers source (TypeScript, TSX, CSS) d'un dossier, hors tests et fichiers générés. */
function sources(dir: string, skip: (file: string) => boolean = () => false): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) {
      if (['node_modules', '.next', '__tests__', 'dist'].includes(name)) continue;
      out.push(...sources(file, skip));
    } else if (/\.(tsx?|css)$/.test(name) && !skip(file)) out.push(file);
  }
  return out;
}

const generated = (f: string) => f.includes(`${path.sep}design${path.sep}tokens.generated`);
const surfaces = {
  'back-office': sources(rel('apps/admin/src')),
  'site public': sources(rel('apps/web/src')),
  'application mobile': [...sources(rel('apps/mobile/app')), ...sources(rel('apps/mobile/src'), generated)],
};

describe('les applications consomment le design system, jamais des valeurs écrites en dur', () => {
  for (const [name, files] of Object.entries(surfaces)) {
    const scan = (kind: string) =>
      files.flatMap((f) =>
        readFileSync(f, 'utf8')
          .split('\n')
          .map((line, i) => ({ at: `${path.relative(root, f)}:${i + 1}`, line, v: violations(line) }))
          .filter(({ v }) => v.includes(kind))
          .map((o) => `${o.at} ${o.line.trim()}`),
      );

    it(`${name} : aucune couleur hexadécimale ou rgb() dans le code`, () => {
      expect(files.length).toBeGreaterThan(5);
      expect(scan('couleur écrite en dur')).toEqual([]);
    });

    it(`${name} : aucune police étrangère au design system (Geist, Source Serif 4, JetBrains Mono)`, () => {
      expect(scan('police étrangère à la référence')).toEqual([]);
    });
  }

  it('le back-office charge les polices et la feuille de variables du design system', () => {
    const layout = readFileSync(rel('apps/admin/src/app/layout.tsx'), 'utf8');
    expect(layout).toContain('@covoiturage/design-system/theme.css');
    expect(layout).toContain('@fontsource-variable/geist');
    expect(layout).toContain('@fontsource-variable/source-serif-4');
    expect(layout).toContain('@fontsource-variable/jetbrains-mono');
  });

  it('le site public charge les polices, les variables et la révélation du design system', () => {
    const layout = readFileSync(rel('apps/web/src/app/layout.tsx'), 'utf8');
    for (const entry of ['@covoiturage/design-system/theme.css', '@covoiturage/design-system/web/reveal.css', '@fontsource-variable/geist', '@fontsource-variable/source-serif-4', '@fontsource-variable/jetbrains-mono']) {
      expect(layout).toContain(entry);
    }
  });

  it('le site public s’appuie sur les variables du design system, en mode clair, sans ombre (hors en-tête) ni dégradé', () => {
    const css = readFileSync(rel('apps/web/src/app/globals.css'), 'utf8');
    expect(css).toContain('var(--color-accent)');
    expect(css).toContain('var(--tap-target-min)');
    expect(css).not.toContain('prefers-color-scheme: dark');
    // La seule ombre autorisée par défaut est celle de l'en-tête (jeton `header`).
    expect(css).not.toMatch(/box-shadow:(?!\s*var\(--shadow-header\))|gradient\(|backdrop-filter|blur\(/);
    expect(css).not.toMatch(/border-radius:(?!\s*(var\(--radius-none\)|0))/);
  });

  it('le back-office s’appuie sur les variables du design system et reste en mode clair', () => {
    const css = readFileSync(rel('apps/admin/src/app/globals.css'), 'utf8');
    expect(css).toContain('var(--color-accent)');
    expect(css).toContain('var(--control-height-md)');
    expect(css).not.toContain('prefers-color-scheme: dark');
    expect(css).not.toMatch(/border-radius:\s*(8|10|12|16)px/);
  });

  it('le mobile charge Source Serif 4, Geist et JetBrains Mono', () => {
    const fonts = readFileSync(rel('apps/mobile/src/ui/fonts.ts'), 'utf8');
    for (const entry of ['@expo-google-fonts/source-serif-4', '@expo-google-fonts/geist', '@expo-google-fonts/jetbrains-mono']) expect(fonts).toContain(entry);
  });

  it('le thème mobile vient du fichier généré et reste en mode clair', () => {
    const theme = readFileSync(rel('apps/mobile/src/ui/theme.ts'), 'utf8');
    expect(theme).toContain("../design/tokens.generated");
    expect(theme).not.toContain('useColorScheme');
    const app = JSON.parse(readFileSync(rel('apps/mobile/app.json'), 'utf8')) as { expo: { userInterfaceStyle: string } };
    expect(app.expo.userInterfaceStyle).toBe('light');
  });

  it('les zones tactiles des boutons mobiles respectent les 48 dp', () => {
    const kit = readFileSync(rel('apps/mobile/src/ui/kit.tsx'), 'utf8');
    expect(kit).toContain('minHeight: MIN_TOUCH');
  });

  it('le garde-fou distingue une vraie couleur d’une ancre ou d’un identifiant CSS', () => {
    expect(violations("const a = { color: '#ff0000' };")).toContain('couleur écrite en dur');
    expect(violations('  color: #fff;')).toContain('couleur écrite en dur');
    expect(violations('background: rgba(0, 0, 0, 0.4)')).toContain('couleur écrite en dur');
    expect(violations('#add { margin: 0 }')).toEqual([]);
    expect(violations('router.push("/aide#fee")')).toEqual([]);
    expect(violations('// Inter-section : texte libre')).toEqual([]);
    expect(violations("fontFamily: 'Inter'")).toContain('police étrangère à la référence');
  });

  it('la configuration Claude Code du design system est complète et cohérente', () => {
    const settings = JSON.parse(readFileSync(rel('.claude/settings.json'), 'utf8')) as {
      hooks: { PostToolUse: Array<{ hooks: Array<{ command: string }> }> };
      permissions: { allow: string[] };
    };
    const command = settings.hooks.PostToolUse[0].hooks[0].command;
    expect(command).toContain('.claude/hooks/design-guard.mjs');
    expect(readFileSync(rel('.claude/hooks/design-guard.mjs'), 'utf8')).toContain('exit(2)');
    // Aucune permission large : seules les commandes du design system sont autorisées.
    for (const rule of settings.permissions.allow) expect(rule).toContain('@covoiturage/design-system');
    for (const file of ['CLAUDE.md', 'rules/design-system.md', 'skills/design-system/SKILL.md', 'commands/design-check.md', 'agents/design-system-reviewer.md']) {
      expect(existsSync(rel('.claude', file)), file).toBe(true);
    }
    const skill = readFileSync(rel('.claude/skills/design-system/SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(skill).toMatch(/^---\nname: design-system\ndescription: /);
    const agent = readFileSync(rel('.claude/agents/design-system-reviewer.md'), 'utf8').replace(/\r\n/g, '\n');
    expect(agent).toMatch(/^---\nname: design-system-reviewer\n/);
    expect(agent).not.toMatch(/^tools:.*\b(Edit|Write)\b/m);
  });
});
