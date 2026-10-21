# Covoiturage Bénin — instructions du projet

Plateforme de partage de trajets au Bénin. Répondre en français. Monorepo pnpm + Turborepo.

| Dossier | Contenu |
|---|---|
| `apps/api` | API NestJS 11, Prisma, PostgreSQL/PostGIS |
| `apps/admin` | Back-office Next.js 15 |
| `apps/mobile` | Application Expo / React Native (projet npm autonome) |
| `packages/design-system` | **Design system unique** (tokens, CSS, thème natif, mouvement, cartes, contrats) |
| `design/` | Spécifications d'origine du design system (entrées de la fusion, ne pas modifier) |
| `docs/` | Plan technique, déploiement, dossier de gestion (`docs/gestion`), design system (`docs/design-system`) |

## Design system

- **Une seule source** : `packages/design-system`. Référence visuelle : **palette et style issus des maquettes Figma de l'étape 8** (fond rosé `#FDF8F7`, bleu d'action `#004686`, orange brique `#A14000`, corps en Source Serif 4, titres Geist, étiquettes « eyebrow »). Spécification : `docs/design-system/DESIGN_SYSTEM.md` ; décisions de fusion : `docs/design-system/FUSION.md`.
- **Jamais de couleur, de police ni de rayon écrits en dur** dans `apps/*` : variables CSS `var(--color-…)` sur le web, `useTheme()` et `space` sur mobile. Un hook (`.claude/hooks/design-guard.mjs`) et un test (`test/usage.test.ts`) le vérifient.
- **Ne jamais supprimer un token** : `src/legacy.ts` et `test/no-regression.test.ts` garantissent qu'aucun token des trois sources d'origine ne se perd.
- Après toute modification des tokens : `pnpm --filter @covoiturage/design-system sync:mobile` puis `pnpm --filter @covoiturage/design-system test`.
- Règles détaillées : `.claude/rules/design-system.md`. Outils : skill `design-system`, commande `/design-check`, agent `design-system-reviewer`.

## Commandes utiles

```bash
pnpm install
pnpm test                                   # tous les tests (nécessite RUN_DB_TESTS=1 et la base pour l'intégration de l'API)
pnpm --filter @covoiturage/design-system test
pnpm --filter @covoiturage/admin build
cd apps/mobile && npx tsc --noEmit && npx jest
```

## Méthode de travail

Pour chaque étape : implémenter, tester, **auditer**, corriger les anomalies par gravité, valider, pousser. Le volet juridique et financier est documenté (`docs/gestion`) mais relève de professionnels : ne jamais présenter un texte juridique comme validé.
