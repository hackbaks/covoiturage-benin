# Brief commun : un agent par spécification de FEATURES.md

Dépôt : `C:\Project\Covoiturage` (monorepo pnpm). Réponds en français. Tu travailles dans **ton propre répertoire de travail git isolé** (worktree) : ne modifie JAMAIS le répertoire principal `C:\Project\Covoiturage`, seulement ton worktree. Pas de sous-agents.

## Ta mission
Une seule spécification de `FEATURES.md` (sa section numérotée) t'est attribuée. Elle est **déjà codée** (API, back-office, mobile) mais **jamais éprouvée** : ton travail est de la rendre réellement conforme.
1. Lis : la section de ta spécification dans `FEATURES.md` (« Spécifications détaillées », « Composants », « Validation »), `STATE.md`, `README.md`, `.claude/CLAUDE.md`, `.claude/rules/design-system.md`, et le code correspondant (`apps/api/src`, `apps/admin/src`, `apps/mobile`).
2. Pour CHAQUE point de « Spécifications détaillées » et de « Validation » : vérifie dans le code et par un test s'il est vrai. Classe : *conforme et prouvé par un test* / *conforme mais non testé* / *partiel* / *absent* / *hors de portée* (dépend d'un tiers).
3. Implémente ce qui est partiel ou absent, en **TDD** (test qui échoue d'abord, correctif minimal), dans l'API, le back-office et le mobile selon ta spécification. Ajoute les tests manquants pour ce qui était conforme sans test. Ne coche une case « Validation » que si un test que tu as écrit ou relu la prouve (cite son nom).
4. Écris `docs/specs/SPEC-NN.md` (NN sur deux chiffres) : un tableau point par point (statut, preuve : fichier ou test, reste à faire) + les limites. Court et exact : n'invente rien.
5. Ne touche pas à ce qui relève d'une autre spécification, sauf nécessité (alors un changement minimal, signalé dans ton rapport). Petits diffs : ils seront fusionnés avec treize autres branches.

## Contraintes du projet
- Design system unique (`packages/design-system`) : aucune couleur, police ni rayon écrits en dur dans `apps/*` (variables CSS, `useTheme()`). Immutabilité, fichiers < 400 lignes, erreurs explicites en français, aucun secret en dur, montants en FCFA entiers. 80 % de couverture sur le code neuf.
- Ne dis jamais d'un texte juridique ou financier qu'il est validé. N'invente aucune API d'opérateur de paiement : ce qui dépend d'un contrat tiers est « hors de portée » et documenté.
- **Travaux déjà en cours ailleurs (ne les refais pas)** : correctifs de sécurité sur `payments/`, `bookings/`, `replacement/` (clé d'idempotence des compléments, prix figé, jeton de webhook, compte de reversement), sur auth/admin/identité/véhicules/users (auto-approbation, masquage des numéros, suppression de compte, OTP, refresh), sur incidents/chat/recherche/trajets (gel de paiement abusable, validation WebSocket, plafonds de brouillons), et sur les fronts (relais des pièces conducteur, UUID, logout, expo-crypto). Ils ne sont pas dans ta base : ne refactore pas ces zones, garde des diffs ciblés.

## Branche et dépôt
- Crée ta branche depuis le commit courant : `git checkout -b feat/spec-NN-<slug>` (le nom exact t'est donné dans ta tâche).
- Commits conventionnels (`feat:`, `fix:`, `test:`, `docs:`), avec en dernière ligne : `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Pousse ta branche : `git push -u origin feat/spec-NN-<slug>` (réessaie jusqu'à 3 fois, le réseau est lent). N'écris JAMAIS sur `main` ni sur `claude/lot1-wip-etat-actuel`, ne fusionne rien, ne fais aucun `--force`.

## Environnement (ton worktree est neuf)
- `pnpm install --frozen-lockfile` à la racine de ton worktree (préfère `--offline` si le magasin est chaud). Si tu touches au mobile : `cd apps/mobile && npm ci`.
- Copie les variables d'environnement : `copy C:\Project\Covoiturage\apps\api\.env apps\api\.env` (identifiants de développement uniquement).
- Base de données : PostgreSQL/PostGIS dans Docker (`covoiturage-postgres-1`, port 5433). Si Docker est arrêté : `docker compose -f infra/docker/docker-compose.yml up -d postgres redis` (n'essaie pas MinIO : l'image est inaccessible). Crée TA base : `docker exec covoiturage-postgres-1 psql -U covoiturage -d postgres -c "CREATE DATABASE cov_specNN"` puis `-d cov_specNN -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;"`, puis depuis `apps/api` : `DATABASE_URL=postgresql://covoiturage:covoiturage@localhost:5433/cov_specNN?schema=public npx prisma migrate deploy && npx prisma generate`.
- Tests : `RUN_DB_TESTS=1 DATABASE_URL=… npx jest <fichiers de ta spécification> --runInBand` pendant le travail. Beaucoup d'agents tournent en même temps : la machine est chargée, des délais peuvent dépasser, **ne lance la suite d'intégration complète qu'UNE fois, à la fin** (référence : 27 suites, 367 tests, 2 ignorés sur la base de départ ; ne dégrade rien). Unitaires : `npx jest src` ; typage : `npx tsc --noEmit` ; back-office : `pnpm --filter @covoiturage/admin test` ; mobile : `cd apps/mobile && npx tsc --noEmit && npx jest` ; design system : `pnpm --filter @covoiturage/design-system test`.
- Migrations : évite de modifier `schema.prisma`. Si c'est indispensable, ajout minimal et migration nommée `02NN_specNN_<description>` (NN = ton numéro, ex. `0205_spec05_…`) pour ne pas entrer en collision avec les autres branches ; `npx prisma generate` ensuite.

## Rapport final (ton dernier message est le livrable)
Branche et hash des commits poussés ; tableau des points de ta spécification (statut avant / après) ; fichiers principaux modifiés ; résultats RÉELS des commandes de test (copie les totaux et les échecs éventuels) ; ce qui reste à faire et pourquoi ; tout changement de contrat d'API ou de schéma susceptible d'entrer en conflit avec une autre branche.
