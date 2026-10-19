# Covoiturage Bénin

Plateforme mobile (Android/iOS), site web et back-office de **covoiturage** au Bénin. Un conducteur publie un trajet et fixe librement son prix ; un passager réserve une place et paie dans l'application (Mobile Money) ; la plateforme prélève une commission transparente. Ce n'est pas un service de taxi/VTC.

Marché de départ : trajets domicile-travail **Porto-Novo ↔ Cotonou**.

> **État du projet :** le code des 14 spécifications de [FEATURES.md](FEATURES.md) existe et est testé automatiquement ; il n'a pas encore été éprouvé sur appareil ni avec un opérateur de paiement réel. Voir [STATE.md](STATE.md) pour ce qui est fait, non éprouvé et à faire, et pour les décisions juridiques et financières en attente.
>
> **Reprendre le travail (autre machine, nouveau modèle) : lire [docs/REPRISE.md](docs/REPRISE.md) en premier.** La branche d'intégration est `claude/lot1-wip-etat-actuel` ; la dernière fusion des agents n'a pas été testée.

## Sommaire
1. [Architecture](#architecture)
2. [Prérequis](#prérequis)
3. [Démarrage rapide](#démarrage-rapide)
4. [Lancer chaque application](#lancer-chaque-application) : [API](#api-nestjs) · [Back-office](#back-office-appsadmin) · [Site public](#site-public) · [Mobile](#application-mobile-expo)
5. [Comptes et données de démonstration](#comptes-et-données-de-démonstration)
6. [Configuration](#configuration)
7. [Fonctionnement métier](#fonctionnement-métier)
8. [Paiement Mobile Money](#paiement-mobile-money)
9. [API : domaines et conventions](#api--domaines-et-conventions)
10. [Base de données](#base-de-données)
11. [Sécurité](#sécurité)
12. [Design system](#design-system)
13. [Tests et qualité](#tests-et-qualité)
14. [Déploiement et CI](#déploiement-et-ci)
15. [Dépannage](#dépannage)
16. [Documentation](#documentation) · [Branches et travail en cours](#branches-et-travail-en-cours) · [Historique des étapes](#historique-des-étapes)

---

## Architecture

```
                 ┌────────────────────┐     ┌────────────────────┐
 Passagers /     │ apps/mobile        │     │ apps/web           │  Site public (:3002)
 conducteurs ───▶│ Expo / React Native│     │ Next.js 15         │
                 └─────────┬──────────┘     └────────────────────┘
                           │ HTTPS (jeton Bearer)
 Équipe ──▶ apps/admin ────┤   Le navigateur parle au serveur Next (BFF) ;
 (:3001, Next.js 15)       │   les jetons restent dans des cookies HttpOnly.
                           ▼
                 ┌────────────────────┐    ┌────────────────────────────────┐
                 │ apps/api (:3000)   │───▶│ PostgreSQL 16 + PostGIS (:5433)│
                 │ NestJS 11, Prisma  │    └────────────────────────────────┘
                 │ /api/v1            │───▶ Stockage S3 (MinIO en local) : pièces d'identité, photos
                 └──┬───────┬─────────┘───▶ SMS, push (Expo/FCM), e-mail, cartes (fournisseurs interchangeables)
                    │       └──▶ Connecteur de paiement (simulé ou MTN MoMo)
                    └──▶ Tâches planifiées (expiration, reversements, remboursements, archivage, purge)
```

| Dossier | Contenu | Port local |
|---|---|---|
| `apps/api` | API NestJS 11, Prisma 6, PostgreSQL/PostGIS, Socket.IO (chat) | 3000 |
| `apps/admin` | Back-office Next.js 15 (finance, identité, véhicules, incidents…) | 3001 |
| `apps/web` | Site public Next.js 15 (pages W01 à W11) | 3002 |
| `apps/mobile` | Application Expo SDK 57 / React Native 0.86, projet **npm autonome** | Metro 8081 |
| `packages/design-system` | Design system unique : tokens, CSS, thème natif, composants | — |
| `packages/shared-types` | Types partagés | — |
| `infra/` | Docker (développement et production), tests de charge k6, scripts | — |
| `design/` | Spécifications d'origine du design system (entrées de la fusion, ne pas modifier) | — |
| `docs/` | Plans, déploiement, paiements, sécurité, dossier de gestion, design system, Figma | — |
| `.claude/` | Configuration Claude Code (règles, agents, hook du design system) | — |

Stack : React Native (Expo) · NestJS · PostgreSQL + PostGIS · Next.js · Socket.IO · Prisma · Docker · GitHub Actions · pnpm + Turborepo.

## Prérequis

| Outil | Version |
|---|---|
| Node.js | 20 ou plus |
| pnpm | 10 (`corepack enable` suffit) |
| Docker (ou PostgreSQL 16 + PostGIS natif) | pour la base, le stockage S3 local, Redis |
| Téléphone avec **Expo Go**, émulateur Android ou simulateur iOS | pour le mobile |

## Démarrage rapide

```bash
git clone https://github.com/AuroraAgenceBJ/covoiturage-benin.git
cd covoiturage-benin
pnpm install

cp .env.example apps/api/.env          # puis remplacer les deux JWT_*_SECRET (32 caractères minimum) :
                                       #   openssl rand -hex 32
pnpm infra:up                          # PostgreSQL/PostGIS :5433, Redis :6379, MinIO :9000/:9001, Mailpit :8025
pnpm --filter @covoiturage/api prisma:deploy      # migrations 0001 à 0012
pnpm --filter @covoiturage/api seed:demo          # comptes et trajet de démonstration (refusé en production)

pnpm --filter @covoiturage/api dev                # API         → http://localhost:3000/api/v1
pnpm --filter @covoiturage/admin dev              # back-office → http://localhost:3001
pnpm --filter @covoiturage/web dev                # site public → http://localhost:3002
cd apps/mobile && npm install && npx expo start   # application mobile
```

Documentation interactive de l'API (hors production) : <http://localhost:3000/api/docs>.

**Bucket de stockage :** l'API ne crée pas le bucket S3. Avant de déposer une pièce d'identité ou une photo de véhicule, créez `covoiturage-documents` dans la console MinIO (<http://localhost:9001>, `minioadmin` / `minioadmin`).

## Lancer chaque application

### API (NestJS)

```bash
pnpm --filter @covoiturage/api dev        # mode veille, http://localhost:3000/api/v1
pnpm --filter @covoiturage/api build && pnpm --filter @covoiturage/api start   # production
```

En développement (`SMS_PROVIDER=console`), **le code SMS (OTP) n'est pas envoyé : il s'affiche dans le journal de l'API** sous la forme `[SMS simulé] …`. Santé : `GET /api/v1/health/ready`.

Créer le premier super-administrateur (si vous n'utilisez pas `seed:demo`) :

```bash
pnpm --filter @covoiturage/api admin:create +229XXXXXXXXXX
```

### Back-office (`apps/admin`)

Interface d'administration en français : tableau de bord, dossiers conducteurs, **identité**, **véhicules**, utilisateurs, trajets, signalements et **incidents**, urgences, comportements, **évaluations**, **remplacements**, points de rendez-vous, **finance** (paiements, reversements, litiges, commission, politique d'annulation, journal comptable), notifications, **sécurité**, exports, paramètres, administrateurs, journal d'audit. Les entrées de menu dépendent du rôle (SUPER_ADMIN, SUPPORT, VERIFICATION, MODERATION, FINANCE).

```bash
pnpm infra:up
pnpm --filter @covoiturage/api prisma:deploy
pnpm --filter @covoiturage/api seed:demo                 # ou admin:create
pnpm --filter @covoiturage/api dev                       # l'API doit tourner (le back-office l'appelle côté serveur)
pnpm --filter @covoiturage/admin dev                     # http://localhost:3001
```

1. Ouvrez <http://localhost:3001> : vous arrivez sur la page de connexion.
2. Saisissez le numéro de l'administrateur (démonstration : `+22901000003`).
3. Relevez le code à 6 chiffres dans le journal de l'API, saisissez-le : vous êtes connecté.
4. Une session d'administration dure au plus 12 h (`ADMIN_SESSION_MAX_HOURS`) ; l'API exige ensuite une nouvelle connexion.

Le back-office est à la **racine** de son port (il n'est pas servi sous un préfixe `/admin`). `API_URL` (variable serveur) pointe vers l'API, par défaut `http://localhost:3000/api/v1`. En production il doit se trouver derrière un reverse proxy de confiance (`TRUSTED_PROXY_HOPS`) : voir [apps/admin/README.md](apps/admin/README.md).

```bash
pnpm --filter @covoiturage/admin test        # 146 tests
pnpm --filter @covoiturage/admin build
```

### Site public

Site responsive (accueil, recherche, détail de trajet, comment ça marche, devenir conducteur, sécurité, aide, textes légaux, téléchargement, contact).

```bash
pnpm --filter @covoiturage/web dev           # http://localhost:3002
```

Le site s'exécute sur le port **3002** pour ne pas entrer en conflit avec l'API (3000) et le back-office (3001). La recherche et le détail utilisent pour l'instant des **données de démonstration** étiquetées (la recherche de l'API exige une connexion). Les textes légaux affichés sont des projets non validés.

### Application mobile (Expo)

Projet autonome (hors workspace pnpm) pour éviter les conflits de résolution de Metro : il utilise **npm** (`.npmrc` : `legacy-peer-deps`).

```bash
cd apps/mobile
npm install
npx expo start            # Expo Go (QR code), émulateur Android (a), simulateur iOS (i)
npm run typecheck && npm test
```

L'application doit joindre l'API. Définissez `EXPO_PUBLIC_API_URL` **avant** de lancer Expo :

| Cas | Valeur |
|---|---|
| Émulateur Android | `http://10.0.2.2:3000/api/v1` |
| Simulateur iOS | `http://localhost:3000/api/v1` (valeur par défaut) |
| Téléphone réel (Expo Go) | `http://<IP du poste>:3000/api/v1` (même réseau Wi-Fi) |
| Production | une URL `https://…` obligatoire (l'application refuse le HTTP en production) |

```bash
# exemple (Windows PowerShell)
$env:EXPO_PUBLIC_API_URL="http://192.168.1.20:3000/api/v1"; npx expo start
# exemple (macOS / Linux)
EXPO_PUBLIC_API_URL=http://192.168.1.20:3000/api/v1 npx expo start
```

Connexion : saisissez un numéro de démonstration (ex. `+22901000002`, passager), puis le code relevé dans le journal de l'API. La bannière « Démonstration » s'affiche en développement (`EXPO_PUBLIC_DEMO_MODE=1` pour la forcer).

Ce que couvre l'application : connexion par téléphone, profil, recherche (filtres, recherches sauvegardées), détail du trajet (prix, commission, véhicule, avis), réservation et **paiement Mobile Money**, annulation avec pénalité calculée, **trajet de remplacement**, identité et véhicules (photos), évaluations, notifications et préférences, historique et transactions, **incidents**, parcours conducteur (brouillons, publication, revenus), chat, SOS, signalement et blocage. Limites : pas de carte intégrée, jamais exécutée sur appareil à ce jour. Détails : [apps/mobile/README.md](apps/mobile/README.md). Pour publier : EAS Build (`eas init` à faire ; aucun `eas.json` n'est fourni).

## Comptes et données de démonstration

`pnpm --filter @covoiturage/api seed:demo` crée (si absents) :

| Rôle | Numéro | Prénom |
|---|---|---|
| Conducteur vérifié (avec véhicule) | `+22901000001` | Kofi |
| Passager | `+22901000002` | Awa |
| Super-administrateur | `+22901000003` | Admin |

et un trajet Cotonou → Porto-Novo demain à 07 h 30 (heure du Bénin). La connexion se fait par code SMS, relevé dans le journal de l'API. Tous les numéros sont fictifs.

Pour essayer un paiement : avec `PAYMENT_PROVIDER=stub`, tout numéro réussit sauf ceux qui se terminent par `0000` (échec simulé). Aucun argent réel n'est jamais engagé avec le fournisseur simulé.

## Configuration

Copier [.env.example](.env.example) vers `apps/api/.env`. Aucun secret réel ne doit être commité.

**API (`apps/api/.env`)**

| Variable | Rôle | Défaut / exemple |
|---|---|---|
| `NODE_ENV`, `PORT` | Mode et port | `development`, `3000` |
| `DATABASE_URL` | PostgreSQL/PostGIS | `postgresql://covoiturage:covoiturage@localhost:5433/covoiturage?schema=public` |
| `REDIS_URL` | Exigée au démarrage par la validation de configuration (le code actuel ne s'en sert pas encore) | `redis://localhost:6379` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Secrets de jetons, **32 caractères minimum** | à générer |
| `JWT_ACCESS_TTL`, `REFRESH_TTL_DAYS` | Durées de vie | `15m`, `30` |
| `OTP_TTL_SECONDS`, `OTP_MAX_ATTEMPTS`, `OTP_MAX_REQUESTS_PER_HOUR` | Code SMS | `300`, `5`, `5` |
| `ADMIN_SESSION_MAX_HOURS` | Durée maximale d'une session d'administration | `12` |
| `CORS_ORIGINS` | Origines autorisées (back-office) | `http://localhost:3001` |
| `TRUST_PROXY` | Nombre de proxys de confiance (production) | vide |
| `PUBLIC_BASE_URL` | Adresse publique (liens de partage, rappels de paiement) | `http://localhost:3000` |
| `SMS_PROVIDER` (`console` \| `http`), `SMS_API_URL`, `SMS_API_KEY`, `SMS_SENDER` | Envoi des SMS | `console` |
| `PUSH_PROVIDER` (`console` \| `expo` \| `fcm`), `EXPO_ACCESS_TOKEN`, `FCM_SERVICE_ACCOUNT_JSON` | Notifications push | `console` |
| `EMAIL_PROVIDER` (`console`), `EMAIL_FROM` | E-mail (journalisé, aucun envoi réel) | `console` |
| `MAPS_PROVIDER` (`stub` \| `google`), `GOOGLE_MAPS_API_KEY` | Cartes et itinéraires | `stub` |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE` | Stockage des pièces et photos | MinIO local |
| `DOCUMENT_EXPIRY_WARNING_DAYS` | Préavis d'expiration des documents | `30` |
| `PAYMENT_PROVIDER` (`stub` \| `mtn`), `PAYMENT_WEBHOOK_SECRET`, `PAYMENT_CHARGE_WAIT_MS`, `MTN_*` | Paiement : voir [Paiement Mobile Money](#paiement-mobile-money) | `stub` |
| `JOBS_ENABLED` | `false` pour désactiver les tâches périodiques | `true` |
| `LEGAL_ENFORCEMENT`, `LEGAL_TEXTS_VALIDATED`, `ALLOW_DRAFT_LEGAL_TEXTS` | Exigence d'acceptation des textes légaux et validation | voir `apps/api/src/config/env.ts` |

**Back-office (`apps/admin`, variables serveur)** : `API_URL` (`http://localhost:3000/api/v1`), `TRUSTED_PROXY_HOPS` (`1`).
**Mobile** : `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_DEMO_MODE`. Toute variable `EXPO_PUBLIC_*` est intégrée à l'application : jamais de secret.

Les **paramètres métier** (commission, politique d'annulation, délai de reversement, fenêtre d'évaluation, délais d'archivage, numéros d'urgence, seuils anti-abus…) se règlent depuis le back-office (table `Setting`, cache de 60 s par instance).

## Fonctionnement métier

**Rôles :** une même personne peut être passager et conducteur. Le conducteur est vérifié (identité, permis, véhicule) avant de publier. Rôles d'administration : SUPER_ADMIN, SUPPORT, VERIFICATION, MODERATION, FINANCE.

**Prix et commission :** le conducteur fixe librement le prix par passager (0 = gratuit, aucun plafond). La commission est configurable (pourcentage de 0 à 50 % ou montant fixe, à la charge du conducteur ou du passager) et affichée avant la réservation. Invariant : *montant payé = net du conducteur + commission*, en FCFA entiers.

**Réservation :**
```
AWAITING_PAYMENT ─paiement confirmé─▶ PENDING ─accepté─▶ ACCEPTED ─▶ (trajet terminé)
      │ expire (15 min, sans prélèvement)   │ refusé / expiré ─▶ remboursement intégral
      ▼                                     └─ annulé ─▶ remboursement selon la politique
   EXPIRED / CANCELLED
```
Un trajet à 0 FCFA passe directement en `PENDING`. Les places ne sont consommées qu'à l'acceptation, par une garde SQL atomique (jamais de survente).

**Paiement et séquestre :** `PENDING → HELD` (fonds en séquestre) `→ RELEASED` (fin de trajet, reversement programmé au conducteur après un délai, 24 h par défaut), `→ REFUNDED / PARTIALLY_REFUNDED`, ou `DISPUTED` (reversement gelé).

**Annulation par le passager (valeurs par défaut) :** gratuite à plus de 24 h du départ, pénalité de 10 % entre 24 h et 2 h, 50 % à moins de 2 h. La pénalité revient au conducteur, commission déduite. Annulation par le conducteur : remboursement intégral et **recherche automatique d'un trajet de remplacement** (1 à 3 offres) ; à défaut, remboursement automatique.

**Confiance et sécurité :** badges identité et véhicule, évaluations réciproques (5 critères, fenêtre de 7 jours, contestation), score de compatibilité explicable, partage de trajet, signalements et incidents, blocage, alerte d'urgence (l'équipe ne peut pas intervenir sur place).

**Notifications :** centre dans l'application, push, SMS pour les événements critiques, préférences et plage silencieuse (UTC+1). Les événements critiques (paiement, remboursement, annulation par le conducteur, urgence) ne sont pas désactivables.

## Paiement Mobile Money

| Fournisseur | `PAYMENT_PROVIDER` | État |
|---|---|---|
| Simulation | `stub` | Disponible. **Refuse de démarrer en production.** |
| MTN MoMo | `mtn` | Connecteur Collection/Disbursement, webhooks signés, rapprochement et bac à sable : écrits sur la branche `claude/lot1-wip-etat-actuel`, tests verts, **jamais essayés contre l'API réelle de MTN** |
| Moov Money, Orange Money | `moov`, `orange` | **Non écrits** : le démarrage échoue explicitement plutôt que de simuler |

Chaque prélèvement exige un en-tête `Idempotency-Key` : une même clé renvoie la même réponse et ne débite qu'une fois. Le numéro débité n'est jamais conservé en clair. Journal comptable (`LedgerEntry`) et journal d'audit sont **en écriture seule** (déclencheur PostgreSQL). Les rappels (webhooks) des opérateurs arrivent sur `POST /api/v1/payments/webhooks/:provider` et sont authentifiés par signature.

Essayer le connecteur MTN sans compte réel, avec le bac à sable local :

```bash
pnpm --filter @covoiturage/api sandbox:mtn    # démarre un faux MTN sur :4010 et affiche les variables à copier dans apps/api/.env
```

Détails, limites et ce qui manque pour la production : [docs/PAIEMENTS.md](docs/PAIEMENTS.md).

## API : domaines et conventions

Préfixe `/api/v1`, jeton `Authorization: Bearer …`, validation stricte des entrées (champs inconnus refusés), limitation de débit globale et resserrée sur les routes sensibles. Documentation interactive : `/api/docs` (hors production).

| Domaine | Exemples de routes |
|---|---|
| Authentification | `POST /auth/otp/request`, `POST /auth/otp/verify`, rafraîchissement du jeton |
| Trajets | `POST /trips` (brouillon ou publication), `POST /trips/:id/publish`, `GET /trips/history`, `GET /trips/:id/available-seats`, `POST /trips/:id/cancel`, `POST /trips/:id/cancel-with-search` |
| Recherche | `GET /trips/search`, `/trips/search/saved`, `/trips/search/suggestions` |
| Réservations | `GET /bookings/quote`, `POST /bookings`, `/reservations/*`, `POST /reservations/:id/transfer` |
| Paiement | `POST /payments/process`, `GET /payments/:id`, `GET /transactions/history`, `GET /transactions/export`, `GET /receipts/:id`, `GET /payouts` |
| Politiques | `GET /commissions/config`, `GET /cancellation-policy` |
| Identité et véhicules | `POST /identity/verify`, `GET /users/:id/identity-status`, `POST /vehicles`, `POST /vehicles/:id/photos` |
| Évaluations | `POST /trips/:id/ratings`, `GET /users/:id/rating-summary`, `POST /ratings/:id/dispute` |
| Notifications | `GET /notifications`, `GET/PUT /notifications/preferences` |
| Incidents | `POST /incidents`, `POST /incidents/:id/message` |
| Administration | `/admin/*` (finance, identité, véhicules, incidents, remplacements, notifications, sécurité, paramètres, audit) |

## Base de données

PostgreSQL 16 + **PostGIS** (extensions `postgis`, `pgcrypto`). Schéma : `apps/api/prisma/schema.prisma`. Les migrations (`0001` à `0012`) s'appliquent avec `prisma migrate deploy`.

- Les index GIST et les contraintes `CHECK` sont ajoutés à la main dans des migrations : une migration générée par `prisma migrate diff` propose de les supprimer, **retirer systématiquement les lignes `DROP INDEX "*_gist"`** (voir `apps/api/prisma/migrations/README.md`).
- `LedgerEntry` et `AuditLog` sont en écriture seule (déclencheur) ; les montants de paiement sont contraints (`payé = net conducteur + commission`).
- Les colonnes géographiques (`geography(Point,4326)`) passent par des requêtes SQL paramétrées.

## Sécurité

- Authentification par téléphone et code SMS, jetons courts, rotation du jeton de rafraîchissement, sessions d'administration limitées dans le temps.
- Back-office en BFF : le navigateur ne parle jamais à l'API ; cookies `HttpOnly`, `SameSite=Strict`, CSP à nonce, journalisation de chaque action sensible avec motif.
- Pièces d'identité et photos hors base, accès par URL signées de courte durée et consultation journalisée ; numéros de téléphone masqués côté équipe (affichage journalisé avec motif).
- Paiement : idempotence, gardes atomiques, journaux en écriture seule, aucun numéro en clair, webhooks signés.
- Détails et limites : [docs/SECURITE.md](docs/SECURITE.md). **Une revue de sécurité indépendante du code de paiement, d'identité et de véhicules reste à faire avant tout pilote.**

## Design system

Source unique : `packages/design-system` (référence visuelle **Omarchy, mode clair** : fond ivoire, accent bleu, Geist + JetBrains Mono, angles carrés, aucune ombre par défaut). Aucune couleur, police ni rayon écrits en dur dans `apps/*` : variables CSS sur le web, `useTheme()` sur mobile. Un hook (`.claude/hooks/design-guard.mjs`) et un test (`test/usage.test.ts`) le vérifient.

Après toute modification des tokens :

```bash
pnpm --filter @covoiturage/design-system sync:mobile
pnpm --filter @covoiturage/design-system test
```

Voir [docs/design-system/DESIGN_SYSTEM.md](docs/design-system/DESIGN_SYSTEM.md), [FUSION.md](docs/design-system/FUSION.md) et [packages/design-system/README.md](packages/design-system/README.md).

## Tests et qualité

| Commande | Dernier résultat connu (branche `claude/lot1-wip-etat-actuel`) |
|---|---|
| `cd apps/api && npx tsc --noEmit && npx jest src` | propre ; 56 suites, 498 tests unitaires |
| `cd apps/api && RUN_DB_TESTS=1 npx jest test --runInBand` (base sur le port 5433) | 27 suites, 367 tests d'intégration (2 ignorés) |
| `pnpm --filter @covoiturage/admin test` | 146 tests |
| `pnpm --filter @covoiturage/web test` | 31 tests |
| `pnpm --filter @covoiturage/design-system test` | 60 tests |
| `cd apps/mobile && npx tsc --noEmit && npx jest` | propre ; 212 tests |
| `pnpm test` / `pnpm build` / `pnpm typecheck` (Turborepo) | tout le monorepo hors mobile |

Sous forte charge ou base arrêtée, quelques tests peuvent dépasser leur délai : relancer la suite concernée seule. Tests de charge : `infra/k6`.

## Déploiement et CI

Serveur unique : Caddy (HTTPS automatique) → API + back-office, PostgreSQL et Redis en réseau interne (`infra/docker/docker-compose.prod.yml`). Images publiées sur GHCR par le workflow « Publication » (étiquette `vX.Y.Z`). **Les images n'ont jamais été lancées de bout en bout** : à valider en préproduction. Procédure complète, sauvegardes et mise à jour : [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) et `infra/docker/prod.env.example`.

CI : `.github/workflows/ci.yml` (installation, typecheck, tests, build).

## Dépannage

| Symptôme | Cause probable | Remède |
|---|---|---|
| Le site public et l'API se disputent le port 3000 | Ancienne configuration du site | Le site tourne sur **3002** ; l'API garde 3000 |
| `Environment validation failed` au démarrage de l'API | Secret JWT trop court ou variable manquante | `JWT_*_SECRET` ≥ 32 caractères ; recopier `.env.example` |
| Pas de code SMS | `SMS_PROVIDER=console` (aucun SMS n'est envoyé) | Lire le journal de l'API : `[SMS simulé] …` |
| Connexion mobile impossible | L'application ne voit pas l'API | `EXPO_PUBLIC_API_URL` (voir le tableau plus haut), même réseau Wi-Fi, pare-feu |
| Échec d'envoi d'une pièce d'identité ou d'une photo | Bucket S3 absent | Créer `covoiturage-documents` dans MinIO (:9001) |
| `pnpm infra:up` échoue sur l'image MinIO (`401` de quay.io) | Registre `quay.io` inaccessible | Démarrer le strict nécessaire : `docker compose -f infra/docker/docker-compose.yml up -d postgres redis` (les tests n'ont besoin que de PostgreSQL) |
| `Can't reach database server at localhost:5433` | Docker arrêté ou base non démarrée | Relancer Docker Desktop, puis `pnpm infra:up` |
| Réservation bloquée en « en attente de paiement » | Paiement non confirmé | Le simulateur échoue pour les numéros finissant par `0000` ; sinon voir `docs/PAIEMENTS.md` |
| `prisma migrate dev` propose de supprimer des index | Index GIST gérés hors schéma | Retirer les `DROP INDEX "*_gist"` |
| Les tests d'intégration sautent | Variable absente | `RUN_DB_TESTS=1` et une base PostgreSQL/PostGIS sur le port 5433 |

## Documentation

| Fichier | Contenu |
|---|---|
| [docs/REPRISE.md](docs/REPRISE.md) | **Guide de reprise** : état de la fusion, première validation à faire, mise en route sur une machine neuve, agents par spécification, sécurité restante |
| [STATE.md](STATE.md) | **État d'avancement** : fait, non éprouvé, reste à faire, décisions à obtenir |
| [FEATURES.md](FEATURES.md) | Spécifications fonctionnelles détaillées (14 fonctionnalités, composants, validation) |
| [docs/PLAN_MISE_EN_PLACE_TECHNIQUE.md](docs/PLAN_MISE_EN_PLACE_TECHNIQUE.md) | Plan d'exécution : phases, modules, base de données, matching, sécurité, tests |
| [docs/PAIEMENTS.md](docs/PAIEMENTS.md) | Paiement, séquestre, remboursements, reversements, connecteurs, conservation |
| [docs/SECURITE.md](docs/SECURITE.md) | Mesures de sécurité faites et non faites |
| [docs/NOTIFICATIONS.md](docs/NOTIFICATIONS.md) | Notifications, préférences, fournisseurs |
| [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) | Exploitation, sauvegardes, mise à jour |
| [docs/design-system/](docs/design-system/DESIGN_SYSTEM.md) | Design system unique et décisions de fusion |
| [docs/figma/](docs/figma/README.md) | Prompts de maquette Figma Make |
| [docs/gestion/](docs/gestion/README.md) | Dossier hors informatique (juridique, données, assurance, finances, pilote) — **rédigé pour l'ancien modèle sans paiement, à refaire avec des professionnels** |
| `docs/*.docx` | Cahier des charges, devis, chiffrage des API (versions d'origine) |
| [apps/admin/README.md](apps/admin/README.md), [apps/mobile/README.md](apps/mobile/README.md) | Détails du back-office et du mobile |

## Branches et travail en cours

- `main` : état validé le plus récent.
- `claude/lot1-wip-etat-actuel` : branche d'intégration du travail en cours. Lot 0 : baseline exécutée. Lot 1 : connecteur MTN MoMo, webhooks, rapprochement, bac à sable. Elle contient tout `main`.

Le premier pilote suppose la résolution des points bloquants listés dans [STATE.md](STATE.md) § 4.1 et des validations juridiques et financières du § 5.

## Historique des étapes

| Étape | Statut |
|---|---|
| 1. Socle (monorepo, API + auth OTP, schéma de données, back-office, mobile, CI) | Terminée |
| 2. Profils, conducteurs, véhicules, documents, vérification admin | Terminée |
| 3. Trajets, cartographie, recherche et matching | Terminée |
| 4. Réservations, notifications, chat, évaluations | Terminée |
| 5. Sécurité utilisateur (signalements, blocage, urgence, partage de trajet, détection d'abus) et API d'administration | Terminée |
| 6. Back-office web (Next.js) | Terminée, étendue aux 10 volets de FEATURES.md |
| 7. Application mobile (React Native) | Terminée, étendue aux 11 volets de FEATURES.md |
| 8. Durcissement, tests de charge, conteneurs et déploiement | Terminée (images non exécutées localement) |
| 9. Dossier hors informatique (juridique, données, assurance, finances, pilote) | Rédigé pour l'ancien modèle, à refaire avec des professionnels |
| 10. Acceptation horodatée des conditions, de la confidentialité et de la charte | Terminée — textes provisoires, validation juridique requise |
| 11. Design system unique (référence Omarchy mode clair) | Terminé, appliqué au back-office, au mobile et au site public |
| 12. Les 14 spécifications de FEATURES.md (prix libre, commission, paiement, identité, véhicules, évaluations, remplacement, notifications, incidents, sécurité) | Codées et testées automatiquement ; non éprouvées en conditions réelles |
| 13. Site public (W01 à W11) | Terminée (données de démonstration pour la recherche) |
