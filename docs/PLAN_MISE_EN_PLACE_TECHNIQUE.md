# Plan de mise en place – Plateforme de covoiturage Bénin (v2)

Objectif : passer du cahier des charges à une plateforme opérationnelle, sécurisée, testée et déployée : application mobile Android/iOS, backend, moteur de matching, back-office et infrastructure de production.

Hors périmètre de ce plan : financement, budgets, devis, paiements par jalons et coûts des fournisseurs (voir les devis dans ce dossier). Le cadre juridique n'est repris que sous forme de **prérequis qui conditionnent les règles métier** (phase 0).

---

## 1. Cycle de réalisation

1. Cadrage et règles (prérequis juridiques / opérationnels)
2. Recherche utilisateur et spécifications
3. Architecture et conception UX/UI
4. Socle technique (dépôts, environnements, CI/CD, auth, base, API)
5. Développement fonctionnel (mobile, matching, réservations, sécurité, back-office)
6. Tests et validation
7. Pilote fermé Porto-Novo ↔ Cotonou
8. Mise en production et amélioration continue

---

## 2. Stack technique

| Couche | Choix | Remarque |
|---|---|---|
| Mobile Android + iOS | **React Native (Expo, TypeScript)** | Expo Router, TanStack Query, axios, expo-secure-store, expo-notifications, react-native-maps, zustand |
| Back-office | **Next.js + TypeScript** | Tailwind, shadcn/ui, TanStack Query/Table |
| Backend | **NestJS + TypeScript** | API REST versionnée `/api/v1`, OpenAPI |
| Base de données | **PostgreSQL 16 + PostGIS** | Contraintes transactionnelles, recherche géographique |
| ORM / migrations | Prisma (+ SQL brut PostGIS) | Migrations versionnées |
| Cache, limitation de débit, jobs | **Redis + BullMQ** | OTP, rate limiting, tâches planifiées |
| Temps réel | Socket.IO (gateway NestJS) | Chat, statuts de réservation |
| Stockage documents | S3-compatible (MinIO en local) | Privé, URLs signées temporaires |
| Push | Firebase Cloud Messaging (+ APNs) | Tokens gérés côté backend |
| SMS / OTP | Interface `SmsProvider` + 2 adaptateurs | Fournisseur remplaçable |
| Cartographie | Google Maps Platform (Places, Geocoding, Routes) via backend | Interface `MapsProvider`, cache Redis |
| Monorepo | pnpm workspaces + Turborepo | `apps/api`, `apps/admin`, `apps/mobile`, `packages/*` |
| CI/CD | GitHub Actions, Fastlane | Staging automatique, production par tag |
| Conteneurs | Docker, docker-compose | Environnement local identique à la prod |
| Observabilité | Sentry, Crashlytics, logs JSON (pino), supervision de disponibilité | Alertes |
| Tests | Jest + Supertest, jest-expo + React Native Testing Library, Detox/Maestro (E2E mobile), Playwright, k6 | Voir phase 9 |

Architecture : **monolithe modulaire** plutôt que microservices au départ, avec des frontières de modules explicites. TypeScript partout (API, back-office, mobile) : types et clients OpenAPI partageables.

### Structure du dépôt

```
covoiturage-benin/
├── apps/
│   ├── api/            # NestJS
│   ├── admin/          # Next.js
│   └── mobile/         # React Native (Expo)
├── packages/
│   ├── shared-types/
│   └── openapi/        # spec + clients générés
├── infra/              # docker, ci, scripts (backup/restore/seed)
├── docs/               # cahier des charges, devis, plans
└── README.md
```

---

## 3. Phase 0 – Prérequis de cadrage (conditionnent les règles métier)

Ce sont des décisions à obtenir avant de figer les règles dans le code. L'équipe technique ne les tranche pas seule.

- **Qualification du covoiturage / partage de frais** : plafond de participation, preuve de trajet préexistant, interdiction d'usage taxi/VTC, assurance, responsabilités, CGU, litiges.
- **Données** : finalités, formalités APDP, durées de conservation, règles d'accès aux documents, exercice des droits, hébergement chez les tiers.
- **Règles opérationnelles à fournir à l'équipe** : critères de vérification des conducteurs, conditions d'acceptation d'un trajet, formule de participation, délai d'acceptation des réservations, conditions d'annulation, signalement/suspension, horaires et responsabilités du support, gestion des accidents et urgences.

**Livrables :** registre des obligations, règles métier validées, matrice des responsabilités, politique de confidentialité préliminaire, registre des risques.
**Critère de sortie :** règles suffisamment claires pour rédiger les spécifications définitives. Les paramètres encore incertains (plafonds, délais, durées) sont stockés en configuration (`settings`) et non codés en dur.

---

## 4. Phase 1 – Étude des utilisateurs et produit

- Profils à étudier : conducteurs réguliers Porto-Novo–Cotonou, conducteurs occasionnels, passagers quotidiens et occasionnels, agents de vérification, support/modération, administrateurs.
- Entretiens : horaires, points de départ, destinations, habitudes, préoccupations de sécurité.
- **14 parcours à documenter** (états normaux, erreurs, interruptions, cas limites) : inscription/connexion ; profil ; documents conducteur ; validation/refus ; trajet ponctuel ; trajet récurrent ; recherche/comparaison ; demande/acceptation/refus ; chat ; réalisation/clôture ; annulation/retard/absence ; évaluation/signalement/blocage ; urgence ; intervention admin.

### Périmètre MVP

| Module | Fonctionnalités |
|---|---|
| Comptes | OTP, profils, sessions, déconnexion |
| Conducteurs | Documents, véhicule, vérification, expiration |
| Trajets | Publication ponctuelle et récurrente |
| Recherche | Départ, destination, date, heure, places |
| Matching | Score de compatibilité explicable |
| Réservations | Demandes, décisions, places disponibles |
| Communication | Chat limité, notifications |
| Sécurité | Signalement, blocage, partage du trajet, urgence |
| Réputation | Notes, commentaires encadrés, fiabilité |
| Administration | Validation, modération, suspension, audit |
| Exploitation | Journaux, monitoring, sauvegardes, alertes |

Hors MVP : paiement intégré, OCR, trajets spontanés avancés, fonctions entreprises.

**Livrables :** spécifications, user stories, critères d'acceptation, règles métier, backlog priorisé.

---

## 5. Phase 2 – Architecture technique

### 5.1 Modules backend (NestJS)

| Module | Rôle |
|---|---|
| `AuthModule` | OTP, sessions, renouvellement et révocation des jetons |
| `UsersModule` | Profils, préférences |
| `DriverVerificationModule` | Dossiers, pièces, vérification, expiration |
| `VehiclesModule` | Véhicules et documents |
| `TripsModule` | Trajets ponctuels et récurrents |
| `RoutingModule` | Géocodage, itinéraires, détours |
| `MatchingModule` | Filtrage, scoring, classement |
| `BookingsModule` | Demandes, acceptation, annulation, places |
| `MessagingModule` | Conversations et messages |
| `NotificationsModule` | Push et SMS |
| `SafetyModule` | Urgences, blocage, signalements |
| `ReviewsModule` | Évaluations, réputation |
| `AdminModule` | Gestion administrative, autorisations |
| `AuditModule` | Journal des actions sensibles |
| `AnalyticsModule` | Indicateurs opérationnels et produit |

### 5.2 Environnements
Développement (données fictives, intégrations simulées), **staging** (recette proche de la production), **production** (accès restreints). Clés, bases, buckets et comptes de services **séparés** par environnement.

### 5.3 Conventions d'API
- REST versionnée `/api/v1`, documentée OpenAPI : codes d'erreur, pagination, validations, autorisations requises.
- Opérations sensibles **idempotentes** (en-tête `Idempotency-Key`) et protégées contre les appels concurrents.

**Livrables :** diagramme d'architecture, modèle de données initial, conventions API, matrice des permissions, stratégie de déploiement.

---

## 6. Phase 3 – Conception UX/UI

- **Écrans mobiles** : inscription et profil ; accueil et recherche (départ, destination, date, horaire, places, trajets récurrents) ; résultats et détail (conducteur vérifié, compatibilité, détour, horaires, places restantes, participation, point de rendez-vous) ; réservation et trajet actif (statut, messages, embarquement, partage, urgence).
- **Back-office** : tableau de bord, file des dossiers à vérifier, consultation sécurisée des documents, trajets/réservations, signalements et incidents, modération, paramètres de participation, zones et points de rendez-vous, exports autorisés, journal d'audit.
- **Design system** (Figma) : couleurs, typographie, composants, icônes, espacements, états (chargement, erreur, confirmation), accessibilité.
- Contraintes locales : connexions lentes, appareils variés, données mobiles limitées, français simple.
- Tests d'utilisabilité avant gel des interfaces.

**Livrables :** wireframes, prototypes, design system, specs responsive, règles d'accessibilité.

---

## 7. Phase 4 – Socle de développement

1. Dépôts GitHub, branches (`main` protégée, `develop`, `feature/*`), conventions de commits, revues de code.
2. Initialiser backend, mobile et back-office.
3. Lint, formatage, contrôle de types, tests.
4. Configuration par environnement, **gestion centralisée des secrets**.
5. Migrations de base de données.
6. Pipelines CI (tests + vérifications), déploiement automatique vers staging.
7. Journaux structurés, suivi d'erreurs, alertes.
8. Documentation d'installation locale ; données de démonstration et comptes de test.

**Critère de sortie :** chaque développeur lance le projet, les tests tournent automatiquement, une première version du backend est en staging.

---

## 8. Phase 5 – Base de données

### 8.1 Tables principales

| Table | Responsabilité |
|---|---|
| `users` | Identité applicative, téléphone, statut, profil |
| `user_preferences` | Préférences de déplacement et de mise en relation |
| `auth_sessions` | Sessions et révocation |
| `otp_requests` | Demandes OTP, tentatives, expirations |
| `drivers` | Profil conducteur, statut de vérification |
| `driver_documents` | Métadonnées des pièces, dates d'expiration |
| `vehicles` / `vehicle_documents` | Véhicules, documents et validité |
| `recurring_trips` | Règles de récurrence |
| `trips` | Trajets publiés et occurrences |
| `trip_waypoints` | Points intermédiaires et rendez-vous |
| `bookings` / `booking_passengers` | Demandes et états ; passagers associés si autorisé |
| `conversations` / `messages` | Échanges entre participants autorisés |
| `notifications` | Canaux et statuts de livraison |
| `reviews` | Évaluations après trajet |
| `reports` / `blocks` | Signalements, blocages |
| `emergency_events` | Événements de sécurité et actions |
| `admin_roles` | Rôles et permissions |
| `audit_logs` | Historique des opérations sensibles |
| `public_meeting_points` | Points de rendez-vous publics ou approuvés |
| `settings`, `zones`, `fare_limits`, `integration_events` | Paramètres métier, zones, limites de participation, événements d'intégration |

### 8.2 Relations clés
Un utilisateur a plusieurs véhicules ; un conducteur publie plusieurs trajets ; un trajet a plusieurs points de passage, une capacité max et des places disponibles ; il reçoit plusieurs demandes ; une réservation lie un passager à un trajet ; une évaluation est liée à un trajet réalisé et à ses participants ; un document appartient à un conducteur ou un véhicule ; toute action admin sensible est liée à un acteur et à un événement d'audit.

### 8.3 Contraintes
- Clés uniques et étrangères ; `CHECK` sur dates, capacités, états.
- Index GIST PostGIS ; index sur trajets actifs, dates, zones.
- **Transactions atomiques pour les réservations** (`SELECT … FOR UPDATE` sur le trajet + contrainte `places_disponibles >= 0`) : protection contre la double réservation de la dernière place.
- Historisation des changements importants.
- Suppression/anonymisation conforme à la politique de conservation.

**Livrables :** diagramme entité-association, migrations, index, données de test, documentation.

---

## 9. Phase 6 – Développement fonctionnel (lots A à J)

Chaque lot inclut API, interface, validations, tests et documentation.

### Lot A – Authentification et comptes
- Inscription par téléphone, envoi/vérification OTP, expiration, limitation des tentatives et des envois.
- Session, renouvellement sécurisé (refresh rotatif), révocation, déconnexion, gestion des comptes bloqués/suspendus/supprimés.
- Codes OTP **jamais en clair** dans les journaux (stockés hachés) ; réponses qui ne révèlent pas si un numéro existe.

### Lot B – Vérification conducteurs et véhicules
Workflow : `SUBMITTED → UNDER_REVIEW → VERIFIED | TO_COMPLETE | REJECTED`.
- Dépôt sécurisé, champs obligatoires, dates d'expiration, historique des décisions, demande de correction, motif de refus, notifications.
- Suspension automatique des capacités de conduite si une condition n'est plus remplie (job quotidien).
- Accès aux documents limité par rôle admin, chaque consultation journalisée.
- L'interface distingue informations contrôlées, documents validés et limites du contrôle (pas de « garantie absolue »).

### Lot C – Publication des trajets
- Origine, destination, date/heure, places, points de rendez-vous, détour maximal, participation indicative, conditions, ponctuel ou récurrent.
- Modification, annulation, expiration, notifications aux passagers concernés.
- **Récurrence ≠ occurrences** : chaque occurrence a ses réservations, places et états ; modifier la règle ne touche pas silencieusement les trajets déjà réservés.

### Lot D – Cartographie et matching
Pipeline :
1. Validation des origines/destinations.
2. Géocodage et normalisation.
3. **Filtres bloquants** : date, heure, statut, places disponibles, conducteur vérifié.
4. Comparaison itinéraires / points de rendez-vous (PostGIS : `ST_DWithin`, `ST_LineLocatePoint`).
5. Détour imposé au conducteur (Routes API sur les meilleurs candidats uniquement).
6. Chevauchement d'itinéraire, proximité embarquement/descente.
7. Préférences compatibles.
8. Score et classement, avec **explication lisible** des facteurs.

Modèle initial, à calibrer sur les essais :

```
S = 0,25·P + 0,25·I + 0,20·H + 0,15·D + 0,10·F + 0,05·R
```
P proximité des points de rendez-vous, I compatibilité des itinéraires, H horaires, D acceptabilité du détour, F disponibilité des places, R fiabilité documentée du conducteur. Composantes normalisées sur [0,1]. Les poids sont un point de départ, pas une formule validée. Disponibilité et contraintes bloquantes sont des **filtres**, pas des termes compensables. Le score n'est pas une probabilité de réussite : « 92 % compatible » ne veut pas dire 92 % de chances que le trajet ait lieu.

Mise en cache des géocodages/itinéraires (Redis) dans le respect des conditions du fournisseur, invalidée si un changement peut modifier le matching.

### Lot E – Réservations et places
- Machine à états réservation : `pending → accepted | rejected | expired | cancelled`.
- Machine à états trajet (séparée) : `scheduled → in_progress → completed | cancelled`.
- Création, acceptation/refus, expiration automatique, notifications, mise à jour des places, annulation par les parties autorisées, règles de libération des places, historique d'événements, prévention des doublons et demandes incompatibles.
- Places confirmées au moment défini par la règle métier, sous transaction (voir 8.3).

### Lot F – Communication et notifications
- Conversation réservée aux participants autorisés ; messages prédéfinis (embarquement, retard, point de rendez-vous) ; numéro masqué si possible.
- Push, SMS de secours pour événements critiques, préférences, statuts de livraison, nouvelles tentatives.
- Notifications **idempotentes** et indépendantes de l'ouverture de l'app.

### Lot G – Réalisation et évaluation
- Rappel avant départ, confirmation d'embarquement, clôture, traitement des absences.
- Notation réciproque (ponctualité, communication, respect), signalement d'évaluation abusive, calcul documenté de la fiabilité.
- Évaluation possible uniquement pour participants éligibles d'un trajet réalisé ; réputation résistante aux faux comptes, répétitions et manipulations.

### Lot H – Sécurité et prévention des abus
- Signalements (utilisateur, trajet, message), blocage, bouton d'urgence, partage du trajet avec un proche, informations conducteur/véhicule avant embarquement.
- Suspension/réactivation, détection des comportements anormaux, limites de publication et de réservations, contrôle du respect des règles de partage de frais.
- Le bouton d'urgence déclenche une **procédure opérationnelle documentée** ; l'app ne promet pas un secours immédiat (réseau, disponibilité du support).

### Lot I – Trajets spontanés (après validation du cycle classique)
Annonce « Je pars bientôt », validité courte, expiration automatique, priorité géographique, places actualisées, protections anti-publication répétitive assimilable à du transport à la demande.

### Lot J – Back-office
Dossiers, utilisateurs, trajets, réservations, signalements, incidents, paramètres. Rôles : super-admin (configuration globale), support (consultation autorisée), vérification (dossiers conducteurs), modération (signalements, suspensions), finance (consultation opérationnelle, si maintenu avant le paiement). Permissions explicites par rôle, opérations sensibles tracées, exports limités au strict nécessaire.

---

## 10. Phase 7 – Sécurité, confidentialité, conformité technique

### 10.1 Contrôles
- Authentification et autorisation côté serveur ; contrôle par rôle **et par ressource** (propriété d'une réservation, d'un message, d'un document vérifiée à chaque opération).
- Protection contre injections, accès directs non autorisés, abus d'API ; limitation de débit (OTP, recherches, actions sensibles).
- Validation stricte des entrées ; HTTPS ; secrets et jetons protégés ; analyse des dépendances.
- Fichiers téléversés : contrôle du type réel, stockage privé.
- Journalisation des événements de sécurité sans données sensibles.

### 10.2 Données personnelles
- Adresse exacte du domicile non publiée par défaut ; points de rendez-vous publics/approuvés.
- Documents : stockage privé, accès temporaire, permissions minimales, durée de conservation, suppression sécurisée, consultations journalisées, jamais dans les journaux techniques ni outils d'analyse.
- Localisation protégée pendant et après le trajet ; collecte en arrière-plan limitée au nécessaire.

### 10.3 Réponse aux incidents
Procédures pour : compromission de compte, fuite de documents, accès admin abusif, fraude/faux documents, incident impliquant un conducteur, indisponibilité de services externes, perte/corruption de données. Définir responsables, délais, conservation des preuves, communications et notifications aux autorités.

**Livrables :** modèle de menaces, registre des traitements, matrice d'accès, politique de conservation, procédures d'incident, résultats des contrôles.

---

## 11. Phase 8 – Services externes

Intégration derrière des interfaces internes (remplaçables).

| Service | Travail |
|---|---|
| SMS / OTP | Choix du fournisseur, intégration, quotas, limites, fournisseur de secours |
| Cartographie | Géocodage, autocomplétion, affichage |
| Itinéraires | Distance routière, temps, comparaison de parcours |
| Push | Configuration Android/iOS, tokens, gestion d'erreurs |
| Stockage objet | Upload privé, URLs temporaires, suppression |
| Email transactionnel | Alertes admin et communications nécessaires |
| Monitoring | Erreurs, disponibilité, alertes |
| Paiement (phase 2) | Intégration séparée, webhooks, rapprochement ; après validation des règles de partage de frais |

Clés secrètes côté serveur uniquement ; clés publiques restreintes ; quotas, alertes de consommation et plafonds configurés avant la production.

---

## 12. Phase 9 – Tests et qualité

### 12.1 Types de tests
- **Unitaires** : règles métier, transitions d'état, validations, scoring, capacités.
- **Intégration** : API ↔ PostgreSQL/PostGIS, stockage, OTP, notifications.
- **Mobiles** : Android et iOS ciblés, permissions, notifications, coupures réseau, changements d'état de l'app.
- **Sécurité** : accès non autorisés, isolation entre utilisateurs, fichiers, sessions, abus, permissions admin.
- **Performance / résilience** (k6) : recherches simultanées, réservations concurrentes, délais SMS, indisponibilités externes, restauration des données.

### 12.2 Scénarios de recette obligatoires
- Impossible de réserver un trajet complet.
- Deux passagers ne peuvent pas obtenir simultanément la dernière place.
- Une demande expirée ne peut pas être acceptée.
- Un conducteur non vérifié ne peut pas publier un trajet réservable.
- Un document expiré déclenche le comportement prévu.
- Une annulation met à jour places et notifications.
- Aucun accès aux messages/documents d'un autre utilisateur.
- Un trajet annulé n'apparaît plus disponible.
- Pas d'évaluation avant la fin effective du trajet.
- Un admin ne sort pas de ses permissions.
- Une notification en échec est retentée sans doublon métier.
- Les règles de participation bloquent les montants non conformes.
- Les opérations critiques restent cohérentes après une coupure réseau.

### 12.3 Critères de validation
Parcours critiques réussis sur Android et iOS ; tests bloquants passés ; aucune vulnérabilité critique non traitée ; réservations/places cohérentes sous concurrence ; sauvegardes et restaurations vérifiées ; événements visibles dans le back-office ; procédures d'exploitation documentées.

---

## 13. Phase 10 – Pilote fermé Porto-Novo ↔ Cotonou

1. **Préparer** : groupe de volontaires, conducteurs vérifiés avant activation, points de rendez-vous, consignes de sécurité, formation du support, canal de remontée d'incidents.
2. **Observer** : recherches, matchings, demandes, acceptations, annulations, trajets réalisés ; interroger conducteurs et passagers (refus, horaires, détours, points de rendez-vous).
3. **Corriger**, par priorité : sécurité/conformité → erreurs de réservation/capacité → authentification/notifications → correspondances incorrectes → difficultés d'usage → améliorations.
4. **Décider** : ouverture publique seulement si sécurité, conformité, stabilité et exploitation sont satisfaites. **Les seuils sont fixés avant le pilote**, pas après observation.

---

## 14. Phase 11 – Mise en production

### Infrastructure
Backend en environnement isolé ; PostgreSQL avec sauvegardes automatiques ; migrations avec retour arrière ; stockage privé ; journaux centralisés et alertes ; **restauration testée** ; domaines, TLS, règles réseau, accès admin ; quotas des services externes ; procédures de panne et de récupération.

### Application mobile
Identifiants définitifs, certificats et signatures, fiches Google Play / App Store, déclarations de confidentialité, tests de la version candidate, vérification permissions/notifications/liens profonds, soumission aux stores, publication progressive avec retour arrière si possible.

### Préparation opérationnelle
Comptes admin nominatifs avec authentification renforcée, formation vérification/modération, test d'un incident de sécurité, messages d'assistance et réclamations, responsables d'exploitation désignés, documents requis finalisés.

---

## 15. Phase 12 – Après lancement

### Indicateurs

| Indicateur | Mesure |
|---|---|
| Activation | Inscriptions terminées |
| Vérification | Délai et taux de validation des conducteurs |
| Matching | Recherches avec résultats pertinents |
| Conversion | Recherches → demandes |
| Acceptation | Demandes acceptées |
| Réalisation | Trajets confirmés effectués |
| Annulation | Réservations annulées |
| Répétition | Utilisateurs revenant |
| Fiabilité | Retards, absences, incidents |
| Sécurité | Signalements, suspensions, délais de traitement |
| Technique | Disponibilité, erreurs API, latence, échecs de notification |

Définitions normalisées : le taux de réalisation se calcule sur les trajets ayant atteint une échéance permettant de déterminer leur état, pas sur toutes les réservations en cours.

### Opérations
Revue quotidienne des incidents critiques ; suivi des dossiers conducteurs en attente ; revue hebdo des indicateurs ; processus de correction/livraison ; revue des accès admin ; tests de restauration ; revue des dépendances ; révision du matching selon les résultats du pilote.

### Évolutions, dans l'ordre
Stabiliser le MVP → améliorer le matching → optimiser vérification/modération → étendre les zones → trajets spontanés → entreprises/universités → paiement intégré → automatisation documentaire.

---

## 16. Planning indicatif

| Période | Travaux |
|---|---|
| Semaines 1–2 | Cadrage, règles métier, entretiens utilisateurs |
| Semaines 2–4 | Spécifications, parcours, architecture, modèle de données |
| Semaines 3–5 | Maquettes et design system |
| Semaines 4–6 | Socle technique, CI/CD, auth, migrations |
| Semaines 6–9 | Profils, vérification, véhicules, publication des trajets |
| Semaines 8–11 | Recherche géographique, matching, réservations |
| Semaines 9–12 | Notifications, communication, sécurité, réputation |
| Semaines 10–13 | Back-office, modération, audit |
| Semaines 12–15 | Tests de bout en bout, sécurité, performance, corrections |
| Semaines 15–16 | Recette finale, préparation de la publication |
| Après validation | Pilote fermé, corrections, ouverture progressive |

Planning de pilotage, non garanti. Les validations des règles conditionnent les règles définitives ; les délais de validation des stores et la durée du pilote sont à part de la livraison technique.

---

## 17. Rôles

| Rôle | Responsabilités |
|---|---|
| Product Owner | Priorités, périmètre, règles métier, acceptation |
| Chef de projet | Planning, dépendances, risques |
| Architecte technique | Architecture, qualité, décisions structurantes |
| Développeur backend | API, données, sécurité métier, intégrations |
| Développeur mobile | Applications Android/iOS |
| Développeur frontend | Back-office |
| UX/UI Designer | Parcours, maquettes, prototypes, accessibilité |
| QA / Test Engineer | Tests, recette, non-régression |
| Responsable sécurité et données | Contrôles techniques, confidentialité |
| Référent opérationnel | Vérification, assistance, modération, incidents |

Dans une petite équipe, plusieurs rôles peuvent être tenus par une personne, mais aucune responsabilité ne reste sans titulaire.

---

## 18. Checklist globale (35 points)

**Cadrage et conformité** – [ ] Qualification du covoiturage validée · [ ] Règles de partage des frais définies · [ ] Assurance et responsabilités clarifiées · [ ] Formalités APDP identifiées · [ ] Périmètre MVP approuvé · [ ] Critères d'acceptation documentés

**Architecture et conception** – [ ] Architecture documentée · [ ] Modèle de données et migrations définis · [ ] Contrats API documentés · [ ] Parcours mobile et admin conçus · [ ] Permissions et rôles définis · [ ] Maquettes et design system validés

**Développement** – [ ] Auth OTP · [ ] Vérification des conducteurs · [ ] Publication ponctuelle et récurrente · [ ] Recherche et matching · [ ] Réservations concurrentes sécurisées · [ ] Notifications et communication · [ ] Signalements et urgences · [ ] Back-office

**Sécurité et qualité** – [ ] Contrôles d'accès testés · [ ] Documents privés protégés · [ ] Politique de conservation appliquée · [ ] Tests unitaires et d'intégration · [ ] Tests Android et iOS · [ ] Tests de sécurité · [ ] Sauvegarde/restauration vérifiées · [ ] Aucun défaut critique ouvert

**Lancement et exploitation** – [ ] Environnements séparés et sécurisés · [ ] Monitoring et alertes · [ ] Procédures de support · [ ] Applications validées par les stores · [ ] Pilote réalisé · [ ] Critères d'ouverture publique satisfaits · [ ] Maintenance opérationnelle

---

## 19. Ordre de priorité

1. Règles juridiques et opérationnelles.
2. Exigences et critères d'acceptation.
3. Architecture, données, parcours UX/UI.
4. Dépôts, environnements, pipelines.
5. Authentification, profils, vérification.
6. Trajets, cartographie, matching, réservations.
7. Communication, réputation, sécurité.
8. Back-office et outils d'exploitation.
9. Tests complets et recette.
10. Pilote Porto-Novo–Cotonou.
11. Corrections et lancement progressif.
12. Suivi des indicateurs et amélioration.

**Condition de réussite :** traiter la sécurité, les règles de partage des frais, l'intégrité des réservations et la confidentialité comme des exigences fondamentales dès le départ, et non comme des ajouts de fin de projet.

---

## 20. Définition de « terminé » par fonctionnalité

Code relu et fusionné · tests automatisés passants · OpenAPI à jour · testé sur Android et iOS · déployé et démontré en staging.
