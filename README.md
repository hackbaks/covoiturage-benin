# Covoiturage Bénin

Plateforme mobile (Android/iOS) et web (application installable PWA) de **partage de trajets** au Bénin. Un conducteur publie un trajet qu'il devait déjà effectuer et indique ses places libres ; un passager réserve une place et la paie dans l'application (prix fixé par le conducteur, commission de la plateforme). Ce n'est pas un service de taxi/VTC. Le cadre juridique et financier de ce modèle reste à faire valider par des professionnels (voir [STATE.md](STATE.md) § 5).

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
| [`FEATURES.md`](FEATURES.md) | **Spécifications fonctionnelles détaillées** — 14 fonctionnalités clés, composants API/mobile/admin, dépendances, état de mise en place, phases de développement, checklists |

## Structure prévue
```
apps/api      NestJS
apps/admin    Next.js (back-office)
apps/mobile   React Native (Expo)
apps/web      Next.js : site public et application web installable (PWA, routes /app)
packages/     types partagés, spec OpenAPI
infra/        Docker, scripts d'exploitation, agent d'intégration continue auto-hébergé (infra/ci)
docs/
```

## Démarrage local
Guide pas à pas, comptes de démonstration et parcours à essayer : [docs/TESTER_EN_LOCAL.md](docs/TESTER_EN_LOCAL.md).

```bash
pnpm install
cp .env.example apps/api/.env      # puis adapter les secrets
pnpm infra:up                      # PostgreSQL/PostGIS (port 5433), Redis, MinIO, Mailpit
pnpm --filter @covoiturage/api prisma:deploy
pnpm dev                           # API :3000, back-office :3001, site et PWA :3002 (voir apps/admin/README.md)
cd apps/mobile && npm install && npx expo start      # ou, sans Expo : la PWA sur http://localhost:3002/app
```
Documentation de l'API : http://localhost:3000/api/docs (hors production).

## Avancement
| Étape | Statut |
|---|---|
| 1. Socle (monorepo, API + auth OTP, schéma de données, back-office, mobile, CI) | Terminée |
| 2. Profils, conducteurs, véhicules, documents, vérification admin | Terminée |
| 3. Trajets, cartographie, recherche et matching | Terminée |
| 4. Réservations, notifications, chat, évaluations | Terminée |
| 5. Sécurité utilisateur (signalements, blocage, urgence, partage de trajet, détection d'abus) et API d'administration | Terminée |
| 6. Back-office web (Next.js) complet | Terminée — [apps/admin](apps/admin/README.md) |
| 7. Application mobile (React Native) complète | Terminée — [apps/mobile](apps/mobile/README.md) |
| 8. Durcissement, tests de charge, conteneurs et déploiement | Terminée (images non exécutées localement) — [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md) |
| 9. Dossier hors informatique (juridique, données, assurance, finances, pilote) : lettres, documents 10 à 17, plan de lancement | Rédigé, à faire valider par des professionnels — [docs/gestion](docs/gestion/README.md) |
| 10. Acceptation horodatée des conditions, de la confidentialité et de la charte (API et application) | Terminée — textes provisoires, validation juridique requise |
| 11. Design system unique (fusion des trois spécifications, référence Omarchy mode clair) appliqué au back-office et à l'application mobile, avec configuration Claude Code | Terminé — [docs/design-system](docs/design-system/DESIGN_SYSTEM.md), [packages/design-system](packages/design-system/README.md), [.claude](.claude/README.md) |
| 12. Application web installable (PWA) : tous les écrans du mobile, relais sécurisé vers l'API, hors-ligne, image Docker | Écrans terminés et testés (579 tests) ; jamais essayée contre la vraie API ni sur un téléphone — [STATE.md](STATE.md) § 2.6 |

### Créer le premier super-administrateur
```bash
pnpm --filter @covoiturage/api admin:create +22901XXXXXXXX
```
Le compte se connecte ensuite par OTP. Les administrateurs doivent se reconnecter après 12 h (`ADMIN_SESSION_MAX_HOURS`).

### Points à valider avant la production
- Les **numéros d'urgence** par défaut (117, 118, 112) sont modifiables dans le back-office : à vérifier auprès des autorités.
- La **commission** (10 % à la charge du conducteur par défaut), la politique d'annulation et les **seuils anti-abus** sont des valeurs de départ, à fixer après validation du cadre juridique et financier.
- Les paramètres sont mis en cache 60 s par instance de l'API : un changement peut mettre jusqu'à une minute à se propager.
