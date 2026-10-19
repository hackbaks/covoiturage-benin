# Covoiturage Bénin — État d'avancement

**Dernière mise à jour :** 2026-10-18
**Branche d'intégration :** `claude/lot1-wip-etat-actuel` (contient tout `main`)
**Référence fonctionnelle :** [FEATURES.md](FEATURES.md)
**Reprise sur une autre machine :** [docs/REPRISE.md](docs/REPRISE.md) (la fusion du 2026-10-19 de tout le travail des agents dans cette branche n'a pas été testée : la valider en premier).

Ce document dit **ce qui existe et a été vérifié**, **ce qui existe mais n'a jamais tourné en vrai**, et **ce qui reste à faire**. Il distingue volontairement « testé automatiquement » de « éprouvé en conditions réelles » : rien n'a encore été exécuté sur un téléphone, dans un navigateur contre l'API, ni avec un vrai opérateur de paiement.

---

## 0. Baseline exécutée (Lot 0) — 2026-10-15

Environnement réel : conteneur sans démon Docker (`docker ps` échoue). PostgreSQL 16 + PostGIS installés nativement (cluster sur le port 5433, mêmes identifiants que le compose), Redis local. **Les images Docker n'ont donc pas pu être lancées ici** (Lot 5).

| Vérification | Résultat réel |
|---|---|
| `pnpm install --frozen-lockfile` | OK |
| `prisma migrate deploy` (0001 à 0012) + `generate` | OK |
| API `tsc --noEmit` | propre |
| API `eslint` | 0 erreur, 81 avertissements (2 erreurs corrigées) |
| API `jest src` | 52 suites, **447/447** |
| API `RUN_DB_TESTS=1 jest test --runInBand` | **330 verts**, 2 ignorés (90 s) |
| Admin `test` / `build` | **146/146** ; build réussi |
| Web `test` / `build` | **31/31** ; build réussi |
| Design system `test` | **60/60** |
| Mobile `tsc` / `jest` | propre ; **212/212** (y compris `--no-cache`) |
| `pnpm audit --prod` | 6 vulnérabilités (3 hautes : postcss via next, deepmerge-ts via prisma ; 3 modérées) — traitées au Lot 3 |

Correctif d'instabilité : 3 tests mobiles échouaient à froid (délais de rendu). `jest.setup.ts` relève `asyncUtilTimeout` (8 s) et le délai de test (30 s) ; aucun test modifié ni désactivé.

---

## 0 bis. Comparaison des objectifs avec la branche `claude/lot1-wip-etat-actuel` — 2026-10-18

La branche contient **tout `main`** (aucun retard) plus deux commits : *Lot 0* (baseline réelle, stabilisation des tests mobiles, lint API) et *WIP Lot 1* (paiement MTN MoMo). Elle devient la branche d'intégration du travail en cours.

| Objectif (§ 4.1) | Ce que la branche apporte | Écart restant |
|---|---|---|
| **1. Connecteur Mobile Money réel** | **MTN MoMo écrit** : prélèvement (Collection) et reversement (Disbursement), webhooks signés (`POST /payments/webhooks/:provider`), rapprochement des paiements restés en attente (service `reconciliation`), compte de reversement du conducteur (`payout-account`), bac à sable local (`sandbox:mtn`), tests de contrat du fournisseur. Variables `MTN_*` et `PAYMENT_WEBHOOK_SECRET`, refus de démarrer en production avec le bac à sable, une URL non https ou une devise autre que XOF | **Jamais essayé contre l'API réelle de MTN** (il manque contrat, clés et environnement de production). Moov Money et Orange Money : non écrits. Le rapprochement répond au risque « client débité sans réservation » : à vérifier avec un vrai opérateur |
| 2. Revue de sécurité indépendante | Rien | **Non faite** : trois relectures lancées le 2026-10-17 ont été interrompues par la limite d'usage ; à relancer |
| 3. Refonte du cadre juridique et financier | Rien | Inchangé (voir § 5) |
| 4. Essai sur appareil | Rien | Inchangé |
| 5. Services externes (SMS, e-mail, stockage chiffré, comptes de boutiques, domaines, supervision) | Rien | Inchangé |
| Qualité (§ 4.4) | Lint API (0 erreur, 81 avertissements), tests mobiles stabilisés (délais relevés), audit des dépendances : **6 vulnérabilités en production (3 hautes : `postcss` via `next`, `deepmerge-ts` via `prisma` ; 3 modérées)** | Vulnérabilités à traiter (prévu au Lot 3) ; images Docker toujours jamais lancées (Lot 5) |

Vérification réalisée le 2026-10-18 sur la branche, base PostgreSQL/PostGIS sur le port 5433 :

| Contrôle | Résultat |
|---|---|
| API `tsc --noEmit` | propre |
| API `jest src` | 56 suites, 498 tests ; 2 tests du spec MTN ont dépassé leur délai lors d'une exécution sous charge (base alors arrêtée) et passent seuls (26/26) |
| API `RUN_DB_TESTS=1 jest test --runInBand` | **27 suites, 367 tests verts**, 2 ignorés (contre 330 sur `main` : +37 tests d'intégration de paiement) |

Autres changements de cette mise à jour : le site public tourne désormais sur le port **3002** (il partageait le 3000 avec l'API), `.env.example` documente les variables de paiement et d'e-mail, et le [README](README.md) est devenu une documentation complète avec le démarrage du back-office et du mobile.

---

## 1. Vue d'ensemble

| Domaine | État | Vérification |
|---|---|---|
| API (NestJS, PostgreSQL/PostGIS) | Fonctionnalités des 14 spécifications codées ; connecteur MTN MoMo écrit (non éprouvé en réel) | 498 tests unitaires, 367 tests d'intégration (2 ignorés), `tsc` propre |
| Back-office (Next.js 15) | 10 volets de FEATURES.md codés | 146 tests, build réussi (41 routes), `tsc` propre |
| Application mobile (Expo / React Native) | Écrans des 11 volets codés | 212 tests, `tsc` propre, export Android réussi |
| Site public (Next.js 15) | Pages W01 à W11 codées | 31 tests, build réussi |
| Design system unique | En place sur admin, mobile et web | 60 tests (parité CSS, contraste AA, non-régression, usage) |
| Maquette Figma | **Partielle** (fondations, composants, 6 écrans mobiles) | Limites du plan gratuit (3 pages, quota d'appels) |
| Dossier de gestion (juridique, finance, assurance) | Rédigé pour **l'ancien modèle** | **À refaire** (voir § 5) |
| Paiement Mobile Money réel | MTN MoMo **écrit** (webhooks, rapprochement, bac à sable) mais jamais éprouvé en réel ; Moov et Orange absents ; fournisseur simulé par défaut | Tests de contrat et bac à sable local |

Chiffres relevés lors de la dernière validation complète sur la base commune (Docker, port 5433).

---

## 2. Ce qui est fait

### 2.1 Fondations (étapes précédentes, déjà validées)

- Monorepo pnpm + Turborepo : `apps/api`, `apps/admin`, `apps/mobile`, `apps/web`, `packages/design-system`, `packages/shared-types`.
- Connexion par téléphone et code SMS (OTP), sessions, rôles d'administration (SUPER_ADMIN, SUPPORT, VERIFICATION, MODERATION, FINANCE).
- Conducteurs : dossier, documents, expiration, éligibilité à publier.
- Trajets, trajets récurrents, réservations avec acceptation, messagerie par réservation, avis, signalements, blocage, alerte d'urgence, partage de trajet.
- Acceptation versionnée des conditions, de la confidentialité et de la charte du conducteur.
- Purge de conservation des données, journal d'audit, liste de contrôle préproduction.
- Dossier de gestion hors informatique (`docs/gestion`, lettres, plan de lancement).

### 2.2 Design system unique

- Fusion des trois spécifications d'origine, référence Omarchy mode clair (palette ivoire, accent bleu, Geist + JetBrains Mono, angles carrés, aucune ombre par défaut).
- Appliqué au back-office, au mobile et au site public. Aucune couleur, police ni rayon écrits en dur (garde-fou : hook `.claude/hooks/design-guard.mjs` et `test/usage.test.ts`).
- Aucun token perdu (`src/legacy.ts` + `test/no-regression.test.ts`).
- Mouvement de révélation limité aux pages éditoriales du site public.
- Documentation : `docs/design-system/DESIGN_SYSTEM.md`, `docs/design-system/FUSION.md`.

### 2.3 Spécifications de FEATURES.md

| # | Spécification | API | Admin | Mobile | Notes |
|---|---|---|---|---|---|
| 1 | Prix libre + commission | Fait | Fait | Fait | Plus de plafond ; commission configurable (pourcentage ou fixe, payeur conducteur ou passager) |
| 2 | Vérification d'identité | Fait | Fait | Fait | Un seul dossier en attente, décision motivée, document par URL signée courte et consultation journalisée, purge des rejetés |
| 3 | Véhicules (photos, vérification) | Fait | Fait | Fait | 1 à 5 photos, plaque immuable après vérification, piste d'audit |
| 4 | Évaluations réciproques | Fait | Fait | Fait | 5 critères, fenêtre de 7 jours, contestation, suppression par la modération, déprioritisation des conducteurs mal notés |
| 5 | Paiement intégré + commission | Fait (simulé) | Fait | Fait | Séquestre, idempotence, reversements, remboursements. **Aucun opérateur réel** |
| 6 | Publication de trajets | Fait | Fait | Fait | Brouillon, publication, modification, suppression, archivage automatique, préférences |
| 7 | Recherche et correspondance | Fait | Fait | Fait | Filtres, tri, recherches sauvegardées avec alertes, suggestions, score explicable |
| 8 | Réservation et confirmation | Fait | Fait | Fait | Paiement avant transmission au conducteur, places en direct, modification du nombre de places |
| 9 | Annulation | Fait | Fait | Fait | Pénalités par paliers (24 h / 2 h), remboursement partiel, annulation conducteur |
| 10 | Trajet de remplacement | Fait | Fait | Fait | Offres, transfert atomique du paiement, remboursement automatique si rien trouvé |
| 11 | Notifications | Fait | Fait | Fait | Centre IN_APP, préférences, plage silencieuse (UTC+1), événements critiques non désactivables |
| 12 | Historique et transactions | Fait | Fait | Fait | Revenus et montants payés, export CSV, reçus JSON |
| 13 | Incidents et réclamations | Fait | Fait | Fait | Gel automatique des fonds en cas de litige de paiement, échanges avec l'équipe |
| 14 | Sécurité et fiabilité | Fait | Fait | — | Idempotence, gardes atomiques, journaux en écriture seule, limites de débit, tests de concurrence |

### 2.4 Base de données

Migrations `0001` à `0012` appliquées :

- `0009` : paiements, remboursements, reversements, journal comptable, identités, photos de véhicule, messages d'incident, propositions de remplacement, contraintes de cohérence des montants, déclencheurs d'écriture seule sur `LedgerEntry` et `AuditLog`.
- `0010` : reprises sur échec des remboursements et reversements, un seul paiement actif par réservation.
- `0011`, `0012` : e-mail utilisateur, gel de paiement par incident, suivi des remplacements, notes internes d'incident.

### 2.5 Documentation produite

`docs/PAIEMENTS.md`, `docs/SECURITE.md`, `docs/NOTIFICATIONS.md`, `docs/figma/` (prompts de maquette), `docs/design-system/`, `docs/gestion/`, `docs/DEPLOIEMENT.md`.

---

## 3. Ce qui existe mais n'a jamais été éprouvé en vrai

| Élément | Pourquoi c'est un risque |
|---|---|
| Application mobile | Jamais lancée sur un appareil ni un émulateur. Tests avec API simulée, `tsc` et export Android seulement |
| Back-office et site public | Rendu contrôlé en HTML statique ; aucune capture ni contrôle visuel dans un navigateur ; les modales et aperçus interactifs du back-office ne sont pas exercés |
| Parcours de paiement | Seul le fournisseur simulé a tourné (un numéro finissant par `0000` échoue). Aucun opérateur réel |
| Images Docker et déploiement | Jamais construits ni lancés en entier |
| Notifications push, SMS, e-mail | Fournisseurs simulés ou journalisés (aucun prestataire e-mail branché) |
| Cartes | Pas de carte intégrée dans l'application ; Google Maps non branché |

---

## 4. Ce qui reste à faire

### 4.1 Bloquants avant tout pilote

1. **Connecteur Mobile Money réel** (Orange Money, MTN MoMo, Moov Money) : contrats, clés, rapprochement de statut (un paiement interrompu passe en échec après 10 minutes sans interroger l'opérateur ; avec un vrai fournisseur il faut interroger le statut sinon un client débité peut rester sans réservation). Voir `docs/PAIEMENTS.md`.
2. **Revue de sécurité dédiée** du code de paiement, d'identité, de véhicules et d'incidents (non faite). À confier à un relecteur indépendant.
3. **Refonte du cadre juridique et financier** pour le modèle « prix libre + commission + paiement dans l'application » (voir § 5).
4. **Essai sur appareil** de l'application mobile et recette des parcours critiques (réserver et payer, annuler, remplacement, urgence).
5. **Services externes** : agrégateur SMS, prestataire d'e-mail, stockage chiffré réel, comptes de publication Play Store / App Store, noms de domaine, surveillance.

### 4.2 Fonctionnel

- Détection du conducteur absent (no-show) : pas de détection automatique ni de route d'administration dédiée ; la clôture automatique à 6 h rembourse immédiatement.
- Modification des places d'une réservation déjà payée : branchée, à essayer avec un opérateur réel.
- Anonymisation des données financières après 7 ans : non automatisée.
- Export des transactions en PDF : non fait (CSV seulement) ; export CSV mobile partagé en texte.
- Compatibilité détaillée sur mobile : visible seulement si le trajet a été trouvé via la recherche.
- Carte intégrée et recherche par carte (mobile, site, admin).
- Formulaire de contact du site public : affiché mais envoi désactivé (aucun endpoint).
- Site public : recherche et détail sur données de démonstration, car la recherche de l'API exige une connexion ; textes légaux copiés de l'API (à relier à l'API).
- Trajets récurrents : ne vérifient pas encore que le véhicule est actif.
- Paiement en litige : jamais remboursé ni transféré automatiquement par le remplacement (attend l'arbitrage de l'incident).

### 4.3 Back-office

- Bouton de révélation d'un numéro de téléphone (l'endpoint `POST /admin/users/:id/reveal-phone` existe, journalisé avec motif ; pas de bouton).
- Clés `replacement.*` absentes du catalogue de réglages du front.
- Liste de paiements dérivée des écritures comptables et litiges reconstitués depuis le journal d'audit (pas de liste dédiée côté API).
- Historique d'identité limité au statut pour le rôle VERIFICATION.
- Anciennes pages : certaines affichent encore des données personnelles à vérifier.

### 4.4 Qualité et exploitation

- Mesure de couverture globale (mobile : 71 % mesuré avant les derniers tests ; back-office : aucun outil de couverture installé).
- Test de charge réel (les tests de concurrence portent sur 200 demandes simultanées).
- Test de reprise après incident (arrêt de la base, perte de connexion) en environnement proche de la production.
- Limite de débit de `identity/verify` fixée à 10 par minute (au lieu de 5) à cause des tests HTTP existants : à resserrer.
- Trois tests mobiles anciens échouent parfois sous couverture (délais trop courts sous instrumentation).
- Rotation des secrets, TLS, chiffrement au repos, sauvegardes et rétention 7 ans : relèvent de l'exploitation (voir `docs/SECURITE.md`).

### 4.5 Maquette Figma

Fichier de travail : `Market-Covoiturage-with-claude` (plan Starter : 3 pages et quota d'appels limités).

- Fait : variables (couleurs, espacement, rayons, tailles), 12 styles de texte, page Fondations, composants (Bouton, Badge, Champ téléphone, Carte de trajet, Logo, Barre d'onglets), écrans mobiles M01 à M04, M10, M12.
- Reste : écrans mobiles M05 à M73, site public (W01 à W11), back-office (A00 à A16), prototype interactif. Nécessite un plan Professional ou une pause pour renouveler le quota.
- Les écrans réels existent maintenant dans le code : la maquette peut être générée depuis l'application plutôt que dessinée à la main.

---

## 5. Décisions et validations à obtenir

| Sujet | Pourquoi |
|---|---|
| **Modèle économique** | FEATURES.md remplace la « participation aux frais » (partage de frais, sans paiement) par prix libre + commission + paiement. Cela peut faire basculer la plateforme du covoiturage vers un service de transport intermédié : licence de transport, fiscalité des commissions, assurance des passagers, statut des conducteurs. Un professionnel doit trancher avant le pilote |
| **Agrément de paiement** | Encaisser puis reverser des fonds (séquestre) peut nécessiter un agrément d'établissement de paiement ou un partenaire agréé |
| **Documents juridiques** | Conditions, confidentialité, charte, lettres et documents `docs/gestion/01` à `17` décrivent encore l'ancien modèle (participation plafonnée, pas de paiement, journal d'audit conservé 24 mois alors que FEATURES.md exige 7 ans). Les écrans mobile et web signalent « à actualiser » sans contenu validé |
| **APDP** | Déclaration à mettre à jour (pièces d'identité, photos de véhicule, données de paiement) |
| **Mode sombre** | Exclu par décision de fusion ; variante Flexoki sombre possible plus tard |
| **Commission par défaut** | 10 % à la charge du conducteur (valeur de départ, à fixer) ; politique d'annulation 24 h / 2 h (0 %, 10 %, 50 %) à valider |
| **Numéros d'urgence** | 117, 118, 112 : valeurs de départ configurables, non validées |
| **Plan Figma** | Passer en Professional pour terminer la maquette, ou l'abandonner |

---

## 6. Prochaines étapes proposées (ordre conseillé)

1. Revue de sécurité indépendante du code sensible, corrections par gravité.
2. Mise à jour du cadre juridique et financier avec un juriste (modèle de commission, agrément, assurance), puis des textes légaux dans l'API, le mobile et le site.
3. Connecteur Mobile Money réel (un opérateur d'abord) avec rapprochement de statut.
4. Construction et lancement des images Docker, déploiement d'un environnement de préproduction, recette sur appareil.
5. Détection du no-show, carte intégrée, contact et textes légaux du site relié à l'API.
6. Pilote fermé Porto-Novo ↔ Cotonou selon `docs/gestion` (plan de lancement à actualiser).

---

## 7. Commandes de vérification

```bash
pnpm install
cd apps/api && npx prisma migrate deploy && npx prisma generate
cd apps/api && npx tsc --noEmit && npx jest src                      # unitaires
cd apps/api && RUN_DB_TESTS=1 npx jest test --runInBand              # intégration (base Docker, port 5433)
pnpm --filter @covoiturage/admin test && pnpm --filter @covoiturage/admin build
pnpm --filter @covoiturage/web test && pnpm --filter @covoiturage/web build
pnpm --filter @covoiturage/design-system test
cd apps/mobile && npx tsc --noEmit && npx jest
```

---

**Rappel :** ce document ne prétend pas que le produit est prêt. Il est prêt à être **éprouvé** : tout le code des 14 spécifications existe et est testé automatiquement, mais le chemin vers un pilote passe d'abord par les points du § 4.1 et les validations du § 5.
