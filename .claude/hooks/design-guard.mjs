#!/usr/bin/env node
/**
 * Garde-fou du design system (hook PostToolUse sur Edit, Write et MultiEdit).
 *  - Couleur ou police écrite en dur dans une application : message d'erreur renvoyé à Claude (code 2).
 *  - Modification des tokens du package : rappel de resynchroniser le mobile et de lancer les tests.
 * Ne bloque jamais l'écriture (le fichier est déjà enregistré) : il demande une correction immédiate.
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { violations } from './patterns.mjs';

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
let input = {};
try {
  input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
} catch {
  process.exit(0);
}

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const file = input.tool_input?.file_path;
if (!file || !existsSync(file)) process.exit(0);
const rel = path.relative(root, file).split(path.sep).join('/');

const guarded = /^(apps\/admin\/src|apps\/mobile\/app|apps\/mobile\/src)\//;
const exempt = /(__tests__|\/design\/tokens\.generated\.|\.test\.|\.spec\.)/;
const tokenSource = /^packages\/design-system\/src\/(tokens|motion|maps|status|native|components)\.ts$|^packages\/design-system\/src\/theme\.css$/;

if (tokenSource.test(rel)) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext:
          'Tokens du design system modifiés : lancer « pnpm --filter @covoiturage/design-system sync:mobile » puis « pnpm --filter @covoiturage/design-system test » (tokens.ts et theme.css doivent rester identiques ; ne jamais supprimer un token, voir src/legacy.ts).',
      },
    }),
  );
  process.exit(0);
}

if (!guarded.test(rel) || exempt.test(rel) || !/\.(tsx?|css)$/.test(rel)) process.exit(0);

const problems = [];
readFileSync(file, 'utf8')
  .split('\n')
  .forEach((line, i) => {
    for (const v of violations(line)) problems.push(`${rel}:${i + 1} ${v} : ${line.trim().slice(0, 100)}`);
  });

if (problems.length) {
  console.error(
    `Design system : utiliser les tokens (variables CSS var(--color-…) sur le web, useTheme() sur mobile), jamais une valeur écrite en dur.\n${problems.join('\n')}\nVoir docs/design-system/DESIGN_SYSTEM.md.`,
  );
  process.exit(2);
}
