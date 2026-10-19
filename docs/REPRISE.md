# Reprise du travail : guide pour continuer sur n'importe quelle machine

Ce document est écrit pour un **modèle (ou une personne) qui reprend le projet sans aucun contexte**, sur une machine neuve. Lis-le en entier, puis [STATE.md](../STATE.md) et [FEATURES.md](../FEATURES.md). Dernière mise à jour : 2026-10-19.

## 1. Où en est le dépôt

- **Branche d'intégration : `claude/lot1-wip-etat-actuel`** (GitHub : `AuroraAgenceBJ/covoiturage-benin`). C'est la seule branche à utiliser comme base. `main` est en retard (il ne contient ni le connecteur MTN, ni les 14 spécifications étendues, ni les correctifs de sécurité).
- Le **2026-10-19**, tout le travail des agents a été **fusionné dans cette branche, SANS aucun test de vérification** (demande explicite de l'utilisateur, par économie de session). Ce qui est fusionné :
  - les correctifs de sécurité en cours (paiements, authentification/administration/identité, incidents/chat, fronts), commités tels quels, **dont certains sont inachevés** ;
  - les branches `feat/spec-01-prix-commission`, `feat/spec-02-identite`, `feat/spec-03-vehicules`, `feat/spec-05-paiement`, `feat/spec-06-publication`, `feat/spec-08-reservation`, `feat/spec-09-annulation`, `feat/spec-12-historique` ;
  - les mises à jour Dependabot des actions de CI.
- Les branches `feat/spec-04`, `07`, `10`, `11`, `13`, `14` existent sans commit propre : leur travail reste à faire.
- Conflits résolus à la main lors de la fusion (à relire en cas de comportement étrange) : `storage.service.spec.ts` (deux jeux de tests conservés, le second dans `storage.sse.spec.ts`), `trips.service.ts` et `recurring-trips.service.ts` (prix obligatoire du conducteur + quota cartographique `{ userId }`), `apps/mobile/src/api/features.ts` (`getPayment` et `getReceipt` avec `uuidSegment`).

## 2. PREMIÈRE ACTION OBLIGATOIRE : valider la fusion

Rien de ce qui est fusionné n'a été vérifié ensemble. Avant toute nouvelle fonctionnalité :

1. Préparer l'environnement (section 3).
2. `cd apps/api && npx prisma generate && npx tsc --noEmit` : corriger les erreurs de compilation (probable : `test/helpers.ts` et les constructeurs de services modifiés par plusieurs agents, par exemple `IncidentsService`).
3. `npx jest src` puis, base démarrée, `RUN_DB_TESTS=1 npx jest test --runInBand`. **Référence avant fusion (branche Lot 1) : 56 suites / 498 tests unitaires, 27 suites / 367 tests d'intégration (2 ignorés).** Les agents ont ajouté des tests : le total attendu est plus élevé, aucun test existant ne doit disparaître ni être désactivé.
4. `pnpm --filter @covoiturage/admin test && pnpm --filter @covoiturage/admin build`, `pnpm --filter @covoiturage/web test`, `pnpm --filter @covoiturage/design-system test`, `cd apps/mobile && npx tsc --noEmit && npx jest`. Références : admin 177, web 35, design system 60, mobile 223 (mesures de l'agent des fronts, non revérifiées).
5. Migrations : l'ordre est `0001` à `0016` puis `0209_spec09_cancel_reason`. Vérifier `npx prisma migrate deploy` sur une base vide, et qu'aucune migration n'entre en collision (les agents devaient utiliser le préfixe `02NN_specNN_`). Les index GIST ne sont pas dans `schema.prisma` : retirer les lignes `DROP INDEX "*_gist"` d'une migration générée.
6. Corriger les régressions, committer par petits lots, pousser.

## 3. Mise en route sur une machine neuve

Prérequis : Node 20+, pnpm 10 (`corepack enable`), Git, Docker (ou PostgreSQL 16 + PostGIS natif).

```bash
git clone https://github.com/AuroraAgenceBJ/covoiturage-benin.git && cd covoiturage-benin
git checkout claude/lot1-wip-etat-actuel
pnpm install --frozen-lockfile
cp .env.example apps/api/.env                       # remplacer JWT_ACCESS_SECRET et JWT_REFRESH_SECRET (≥ 32 caractères)
docker compose -f infra/docker/docker-compose.yml up -d postgres redis
cd apps/api && npx prisma migrate deploy && npx prisma generate
```

Notes d'environnement apprises (à ne pas redécouvrir) :
- **Docker** : sur Windows, Docker Desktop s'arrête souvent entre deux sessions ; le relancer puis `docker compose … up -d postgres redis`. L'image **MinIO** (`quay.io`) est parfois inaccessible (erreur 401) : démarrer seulement `postgres redis` ; les envois de pièces d'identité et de photos exigent MinIO et un bucket `covoiturage-documents` (créé à la main).
- **Base PostgreSQL** : port **5433**, utilisateur/mot de passe `covoiturage`. Pour isoler des travaux parallèles, créer une base par tâche : `docker exec covoiturage-postgres-1 psql -U covoiturage -d postgres -c "CREATE DATABASE cov_xxx"` puis `CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pgcrypto;` dans cette base, et `DATABASE_URL=postgresql://covoiturage:covoiturage@localhost:5433/cov_xxx?schema=public npx prisma migrate deploy`.
- **Pas de Docker** : PostgreSQL 16 + PostGIS natifs sur le port 5433 suffisent (voir `STATE.md` § 0).
- **Tests d'intégration** : `RUN_DB_TESTS=1`, toujours `--runInBand`. Sous forte charge certains délais sont dépassés : relancer la suite seule.
- Démarrage des applications et comptes de démonstration : [README.md](../README.md).
- **Fins de ligne** : les avertissements « CRLF will be replaced by LF » sont sans conséquence.

## 4. Règles de travail du projet

- Lire `.claude/CLAUDE.md` et `.claude/rules/design-system.md` : design system unique (`packages/design-system`), **aucune couleur, police ni rayon écrits en dur** dans `apps/*`, ne jamais supprimer un token.
- TDD, 80 % de couverture sur le code neuf, immutabilité, fichiers < 400 lignes, erreurs en français, montants en FCFA entiers, aucun secret en dur.
- Ne jamais présenter un texte juridique ou financier comme validé ; n'inventer aucune API d'opérateur de paiement.
- Les journaux comptable (`LedgerEntry`) et d'audit (`AuditLog`) sont **en écriture seule** (déclencheur PostgreSQL) : ne jamais les modifier ni les purger.
- **Commits et pushs fréquents** : le quota d'usage et les coupures de session ont fait perdre du travail ; après chaque étape verte, `git add -A && git commit` puis `git push`.
- **Travailler par petites étapes**, une seule spécification à la fois par agent, et ne pas lancer plus de 5 à 6 agents en parallèle (la machine et le quota saturent).
- Outils : un contrôle (« GateGuard ») bloque la première commande Bash et la première création/modification de chaque fichier tant que des faits ne sont pas présentés en texte (importateurs, nom des appelants, consigne de l'utilisateur) : présenter les faits puis relancer. Les longs *heredocs* Bash échouent parfois : préférer l'outil d'écriture de fichiers.

## 5. Agents par spécification

Le brief commun à donner à un agent qui prend une spécification est **[docs/specs/AGENT-BRIEF.md](specs/AGENT-BRIEF.md)** : mission, branche `feat/spec-NN-<slug>`, base `cov_specNN`, migrations nommées `02NN_specNN_…`, commit et push à chaque étape, rapport final. Chaque agent écrit `docs/specs/SPEC-NN.md` (tableau point par point : conforme et prouvé / non testé / partiel / absent / hors de portée). Fiches existantes : SPEC-01, 02, 03, 06 (voir `docs/specs/`).

Priorités : P1 (1, 2, 3, 5, 6, 7, 8, 14), puis P2 (4, 9, 11, 12), puis P3 (10, 13).

| Spéc. | Branche | Fusionné | Reste à faire (connu) |
|---|---|---|---|
| 1 Prix et commission | `feat/spec-01-prix-commission` | oui | prix suggéré à ne plus exposer aux passagers (vues et types mobiles), tests mobile (FarePreview, TripForm) et page admin des statistiques, test « expose publiquement la commission » instable |
| 2 Identité | `feat/spec-02-identite` | oui (chiffrement serveur des envois seulement) | accès restreint au document, badge dans les annonces et profil, notification, écrans mobile et admin à tester, bucket chiffré à configurer |
| 3 Véhicules | `feat/spec-03-vehicules` | oui | page admin et justificatifs à tester, suites complètes à lancer |
| 4 Évaluations | `feat/spec-04-evaluations` | rien à fusionner | tout vérifier : deux sens, fenêtre de 7 jours, modération, contestation, écrans |
| 5 Paiement | `feat/spec-05-paiement` | oui (travail en cours) | kit de test de contrat pour Moov et Orange, calendrier de reversement admin, reçus, écrans ; **connecteurs Moov et Orange : aucun contrat, hors de portée** |
| 6 Publication | `feat/spec-06-publication` | oui | publication différée automatique non faite ; suites complètes à lancer |
| 7 Recherche | `feat/spec-07-recherche` | rien à fusionner | `arriveBefore` avec la vraie durée, statistiques admin, compatibilité détaillée hors recherche |
| 8 Réservation | `feat/spec-08-reservation` | oui (travail en cours) | restrictions, modification des places d'une réservation payée, concurrence |
| 9 Annulation | `feat/spec-09-annulation` | oui (travail en cours, migration `0209`) | écran admin de la politique, pénalités de réputation, délai de remboursement 24 à 48 h |
| 10 Remplacement | `feat/spec-10-remplacement` | rien à fusionner | détection automatique du conducteur absent, litige, tâche asynchrone, réglages `replacement.*` dans le catalogue |
| 11 Notifications | `feat/spec-11-notifications` | rien à fusionner | un test par type d'événement, push (permissions), purge à 30 jours |
| 12 Historique | `feat/spec-12-historique` | oui (travail en cours) | export PDF absent, anonymisation après 7 ans non automatisée |
| 13 Incidents | `feat/spec-13-incidents` | rien à fusionner | communication admin, gel de paiement abusable (voir § 6) |
| 14 Sécurité | `feat/spec-14-securite` | rien à fusionner | 1000 opérations concurrentes, stockage partagé de la limitation de débit, `TRUNCATE` sur les journaux, test de reprise, checklist d'intrusion |

## 6. Sécurité : constats d'une revue indépendante (2026-10-18) et état

Une revue en cinq périmètres a trouvé **1 critique et plusieurs constats élevés**. Corrigés (confirmés par leur agent, à revalider après fusion) : clé d'idempotence de complément rejouable (critique), complément débité non enregistré, relais journalisé des pièces conducteur, validation d'UUID des actions admin et des liens profonds, déconnexion POST, `expo-crypto` pour les clés d'idempotence, CSP du site, formulaire de contact en POST, chiffrement serveur des envois, contrôle des octets réels des fichiers.

**À vérifier ou à terminer** (la fusion contient du travail interrompu) :
- **HIGH** gel de paiement abusable : un incident « paiement » sur n'importe quelle réservation gèle les fonds sans contrôle humain (gel réservé aux trajets en cours ou terminés avec réservation acceptée, plafonds, validation par l'équipe).
- **HIGH** compte de reversement modifiable sans réauthentification ni délai de carence ni alerte à l'ancien numéro.
- **HIGH** auto-approbation : un administrateur peut décider de son propre dossier (identité, véhicule, conducteur).
- **HIGH** le rôle MODERATION lit les pièces des conducteurs ; export `users.csv` avec 50 000 numéros en clair ; `deleteAccount` laisse le compte de reversement et la plaque.
- **MEDIUM** : prix du trajet non figé entre devis et paiement ; jeton de webhook MTN statique et journalisé ; exception du connecteur traitée comme échec définitif ; limite d'essais OTP contournable en parallèle ; pas de détection de rejeu de jeton de rafraîchissement ; SMS en masse ; recherche par numéro permettant de reconstituer un numéro ; bornes de réglages trop larges ; liste des incidents visible du rôle VERIFICATION ; `targetId` client écrasant la personne déduite ; appels cartographiques payants non bornés ; chat sans validation des entrées.
- **LOW** : voir `docs/SECURITE.md`, notamment `NODE_ENV` par défaut à `development`, `TRUST_PROXY` non validé, limitation de débit en mémoire.

## 7. Ce qui reste à faire pour achever le projet

Liste complète et à jour : [STATE.md](../STATE.md) § 4 et § 5. En résumé : validation de la fusion (section 2) ; terminer les correctifs de sécurité (section 6) ; achever les 14 spécifications (section 5) ; connecteur Mobile Money réel (MTN contre l'environnement réel, Moov et Orange à écrire une fois les contrats obtenus) ; cadre juridique et financier à refaire par des professionnels (modèle prix libre + commission + paiement, agrément, assurance, APDP, textes légaux) ; essai sur appareil et navigateur ; services externes (SMS, e-mail, stockage chiffré, boutiques, domaines) ; images Docker et préproduction ; 6 vulnérabilités de dépendances ; maquette Figma partielle.

## 8. Mettre à jour ce document

À chaque fusion ou fin d'étape : mettre à jour la section 1 (branches, fusions), la section 5 (colonne « Reste à faire ») et [STATE.md](../STATE.md). Ne jamais écrire qu'un point est vérifié sans test qui le prouve.
