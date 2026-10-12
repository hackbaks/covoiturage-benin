# Covoiturage Bénin

Plateforme mobile (Android/iOS) et web de **partage de trajets** au Bénin. Un conducteur publie un trajet qu'il devait déjà effectuer et indique ses places libres ; un passager réserve une place et participe aux frais. Ce n'est pas un service de taxi/VTC.

Marché de départ : trajets domicile-travail **Porto-Novo ↔ Cotonou**.

## Contenu du MVP
- Inscription/connexion par téléphone + OTP, profils passager et conducteur
- Vérification des conducteurs (identité, permis, véhicule, expiration des documents)
- Trajets ponctuels et récurrents, recherche, **matching avec score explicable**
- Réservations, gestion des places, points de rendez-vous
- Chat limité, notifications push et SMS
- Évaluations, signalement, blocage, bouton d'urgence, partage de trajet
- Back-office d'administration (vérification, modération, audit, statistiques)

## Stack
React Native (Expo) · NestJS · PostgreSQL + PostGIS · Redis/BullMQ · Socket.IO · Next.js · Firebase Cloud Messaging · Google Maps Platform · Docker · GitHub Actions

## Documentation (`docs/`)
| Fichier | Contenu |
|---|---|
| `Cahier_des_charges_Covoiturage_Benin_101733.docx` | Cahier des charges fonctionnel et technique |
| `Cahier_de_devis_Covoiturage_Benin_101801.docx` | Budget prévisionnel du MVP, planning, grille de comparaison |
| `Cahier_de_devis_API_Mise_en_production_Covoiturage_101850.docx` | Coût des APIs et services tiers (version générale) |
| `Cahier_de_devis_API_200_utilisateurs_Covoiturage_Benin_101903.docx` | Même chiffrage calé sur 200 utilisateurs |
| [`PLAN_MISE_EN_PLACE_TECHNIQUE.md`](docs/PLAN_MISE_EN_PLACE_TECHNIQUE.md) | Plan d'exécution complet : phases, modules, base de données, matching, sécurité, tests, déploiement |

## Structure prévue
```
apps/api      NestJS
apps/admin    Next.js (back-office)
apps/mobile   React Native (Expo)
packages/     types partagés, spec OpenAPI
infra/        Docker, CI, scripts
docs/
```

## Démarrage local
```bash
pnpm install
cp .env.example apps/api/.env      # puis adapter les secrets
pnpm infra:up                      # PostgreSQL/PostGIS (port 5433), Redis, MinIO, Mailpit
pnpm --filter @covoiturage/api prisma:deploy
pnpm dev                           # API :3000, back-office :3001
cd apps/mobile && npm install && npx expo start
```
Documentation de l'API : http://localhost:3000/api/docs (hors production).

## Avancement
| Étape | Statut |
|---|---|
| 1. Socle (monorepo, API + auth OTP, schéma de données, back-office, mobile, CI) | Terminée |
| 2. Profils, conducteurs, véhicules, documents, vérification admin | Terminée |
| 3. Trajets, cartographie, recherche et matching | Terminée |
| 4. Réservations, notifications, chat, évaluations | Terminée |
| 5. Sécurité utilisateur, signalements, back-office complet | À faire |
| 6. Durcissement, tests de charge, déploiement | À faire |
