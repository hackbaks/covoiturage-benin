# Déploiement et exploitation

## Architecture cible (serveur unique)
Caddy (HTTPS automatique) → API NestJS + back-office Next.js + site public Next.js ; PostgreSQL/PostGIS et Redis en réseau interne.
Fichier : `infra/docker/docker-compose.prod.yml`. Les images sont publiées sur GHCR par le workflow « Publication » (étiquette `vX.Y.Z`).

## État de la mise en production (21 octobre 2026)

**Prêt dans le dépôt** : images Docker de l'API, du back-office **et du site public** (`apps/web/Dockerfile`, service `web` du compose, domaine `WEB_DOMAIN` dans Caddy), publication GHCR (`publish.yml`) et vérification de construction en CI pour les trois images, migrations jusqu'à `0018`, profils de build mobile (`apps/mobile/eas.json`), sauvegarde/restauration, sondes de santé. Les images n'ont toujours **pas** été construites dans l'environnement de développement (pas de démon Docker) : le premier essai se fait en préproduction.

**Bloquant, hors du dépôt (à fournir par l'organisation)**
1. **Connecteur de paiement Mobile Money** : seul « stub » (simulation) existe et l'API **refuse de démarrer en production** avec lui. Il faut un contrat et des identifiants MTN MoMo / Moov Money / Orange Money (ou un agrégateur), puis écrire le connecteur (`docs/PAIEMENTS.md`, `apps/api/src/payments/provider.factory.ts`). Alternative à décider : un pilote sans paiement en ligne (`payments.enabled=false`), qui demande un mode de fournisseur « aucun » à ajouter à l'API.
2. **Textes juridiques validés** par un avocat (`LEGAL_TEXTS_VALIDATED=true` après avoir changé la version) ; validation de l'agrément ou du cadre pour la détention de fonds (séquestre) et de l'assurance.
3. **Serveur** (VPS), **deux ou trois noms de domaine** (`API_DOMAIN`, `ADMIN_DOMAIN`, `WEB_DOMAIN`), ports 80/443 ouverts.
4. **Fournisseur SMS** (`SMS_PROVIDER=http` : adapter `http-sms.provider.ts` au contrat retenu), **clé Google Maps**, **stockage S3** réel (clés autres que `minioadmin`), **jeton Expo** pour les notifications push.
5. **Comptes de publication** : Google Play et Apple Developer ; icône, écran de lancement et visuels des fiches (non présents dans `apps/mobile` : à fournir). Remplacer `exemple.bj` dans `eas.json` par les vraies adresses, puis `eas build --profile production`.
6. **Valeurs de configuration** à saisir dans le back-office après la première connexion : plafond de prix par pays (`fare.cap`) et par corridor, pays et corridors ouverts, pièces exigées, commission et règles d'annulation (version 1 par défaut).

**À exécuter juste avant le déploiement (étape 8)**
- Compter les conducteurs qui seront bloqués faute de carte grise/assurance : `docs/PIECES_ET_STATUTS_CONDUCTEUR.md` § 6, ou l'aperçu `POST /admin/countries/:id/document-requirements/preview`. Prévenir les conducteurs et renforcer la file de vérification.
- Compter les trajets de conducteurs suspendus à annuler : `docs/SUSPENSION_ET_TRAJETS.md` § 5.
- La migration `0018` est additive : sauvegarde (`backup.sh`) puis `migrate deploy` ; tester la restauration avant.

**Reporté** : étape 7 (notifications de paiement signées, interrogation du statut avant échec, rapprochement avec les relevés) : à faire avec le choix du prestataire de paiement.

## Première mise en service
1. DNS : trois enregistrements (`API_DOMAIN`, `ADMIN_DOMAIN`, `WEB_DOMAIN`) vers le serveur ; ports 80/443 ouverts, le reste fermé.
2. `cp infra/docker/prod.env.example infra/docker/prod.env`, puis remplir **toutes** les valeurs (secrets : `openssl rand -hex 32`). Le fichier est ignoré par git.
3. `docker compose -f infra/docker/docker-compose.prod.yml --env-file infra/docker/prod.env up -d`.
   Le service `migrate` applique les migrations avant l'API.
4. Créer le premier super-administrateur :
   `docker compose … run --rm api node dist/scripts/create-admin.js +229XXXXXXXXXX`
5. Vérifier : `https://API_DOMAIN/api/v1/health/ready` répond 200.

## Mise à jour
`TAG=vX.Y.Z` dans `prod.env`, puis `docker compose … pull && docker compose … up -d`. Les migrations sont rejouées (idempotentes) ; l'API s'arrête proprement (SIGTERM, 30 s).
Retour arrière : remettre l'ancien `TAG`. Une migration déjà appliquée n'est pas annulée : écrire les migrations de façon rétro-compatible (ajout avant suppression).

## Sauvegardes
- `infra/scripts/backup.sh` (cron quotidien) ; **copier les fichiers hors du serveur**. `restore.sh` restaure dans une base vide.
- Tester la restauration sur une autre machine avant la mise en production, puis périodiquement.
- Les pièces des conducteurs sont dans le stockage S3 : activer le versionnage et la réplication côté fournisseur.

## Surveillance
- `/api/v1/health/live` (vivacité) et `/api/v1/health/ready` (503 si la base est injoignable) : à brancher sur une sonde externe.
- Journaux JSON (pino) sur la sortie standard : `docker compose logs -f api`. Les numéros et codes OTP n'y figurent pas.
- Le suivi d'erreurs (Sentry ou équivalent) **n'est pas intégré** : à brancher une fois l'outil choisi.

## Textes juridiques
L'application affiche les conditions d'utilisation, la politique de confidentialité et la charte du conducteur, et **enregistre l'acceptation de chaque version** (table `LegalAcceptance`). Sans acceptation de la version en vigueur, l'API refuse la réservation, le passage en mode conducteur et la publication de trajets.
- Les textes sont dans `apps/api/src/legal/legal.constants.ts` ; ce sont des **projets**. Après validation par l'avocat : corriger les passages entre crochets, **changer le numéro de version** (tout le monde devra réaccepter), puis mettre `LEGAL_TEXTS_VALIDATED=true`.
- En production l'API **refuse de démarrer** si les textes ne sont pas validés ou si `LEGAL_ENFORCEMENT=false`. Préproduction : `ALLOW_DRAFT_LEGAL_TEXTS=true`.
- Hors production, l'exigence est désactivée par défaut (`LEGAL_ENFORCEMENT=true` pour la tester).

## Test de charge
`k6 run -e BASE_URL=https://préprod infra/k6/smoke-load.js` (lecture seule). Seuils : < 1 % d'erreurs, p95 < 500 ms. À lancer en préproduction uniquement.

## Application mobile
Builds Android/iOS via EAS (`eas build`), `EXPO_PUBLIC_API_URL` pointant vers l'API publique. Identifiants de publication (Google Play, Apple) à créer par l'organisation.

## Prérequis à valider avant le lancement
- **Fournisseur SMS** : `SMS_PROVIDER=http` envoie `{to, from, text}` en JSON avec un jeton Bearer. Adapter `apps/api/src/sms/http-sms.provider.ts` au contrat de l'agrégateur retenu.
- Numéros d'urgence, barème de participation et seuils anti-abus (voir README) : valeurs de départ à faire valider.
- Les images Docker et le compose de production **n'ont pas été exécutés** dans l'environnement de développement (pas d'accès au registre) : premier essai à faire en préproduction.

## Préproduction : liste de contrôle
Environnement identique à la production, avec des données fictives, avant toute ouverture publique.

**Secrets à fournir** (voir `infra/docker/prod.env.example`) : `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (32 caractères minimum, distincts), `SMS_API_URL` / `SMS_API_KEY`, `GOOGLE_MAPS_API_KEY`, `S3_ACCESS_KEY` / `S3_SECRET_KEY` (autres que `minioadmin`), `EXPO_ACCESS_TOKEN` (facultatif).

**Parcours à dérouler et cocher**
1. `docker compose … up -d` : tous les services « healthy », `/api/v1/health/ready` en 200.
2. Créer un super-administrateur ; se connecter au back-office par SMS réel.
3. Mobile (build EAS interne) : inscription, profil, candidature conducteur avec pièces (envoi vers S3 réel), validation dans le back-office.
4. Publier un trajet, le trouver à la recherche, réserver, accepter, discuter, noter.
5. SOS avec et sans GPS : l'alerte apparaît dans « Urgences ».
6. Suppression de compte ; vérifier la purge (`RetentionService`) dans les journaux le lendemain.
7. `backup.sh` puis `restore.sh` sur une base vide.
8. `k6 run -e BASE_URL=… infra/k6/smoke-load.js`.
9. Arrêt/redémarrage du serveur : reprise sans intervention.

Les points 1 et 8 sont les premiers essais réels des images Docker.
