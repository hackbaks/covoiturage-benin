# Déploiement et exploitation

## Architecture cible (serveur unique)
Caddy (HTTPS automatique) → API NestJS + back-office Next.js + site public / application web installable (PWA) ; PostgreSQL/PostGIS et Redis en réseau interne.
Fichier : `infra/docker/docker-compose.prod.yml`. Les images sont publiées sur GHCR par le workflow « Publication » (étiquette `vX.Y.Z`).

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

## Envoi des pièces depuis la PWA (CORS du stockage)
Les pièces (identité, permis, photos de véhicule) partent **directement du navigateur vers le stockage S3** avec une autorisation signée par l'API : elles ne passent ni par le relais ni par l'API. Le navigateur n'accepte cet envoi que si le bucket l'autorise explicitement (règle CORS). Sans elle, le navigateur considère chaque envoi comme échoué (il refuse de lire la réponse du stockage) et l'écran affiche « L'envoi du fichier a échoué », alors que l'API répond normalement ; le fichier, lui, atteint tout de même le bucket et y reste orphelin (sans conséquence, mais inutile : à purger si la règle a manqué longtemps).

À appliquer sur le bucket `S3_BUCKET` (exemple S3 / compatible ; remplacer l'origine par `https://<WEB_DOMAIN>`) :
```json
[
  {
    "AllowedOrigins": ["https://app.exemple.bj"],
    "AllowedMethods": ["POST"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```
- Une seule origine, jamais `*` : le bucket est privé, mais un envoi autorisé depuis n'importe quel site n'est pas souhaitable.
- `POST` seulement : l'autorisation signée est un formulaire `POST` ; aucune lecture directe n'est ouverte (les pièces sont lues par URL signée de courte durée).
- Avec MinIO (préproduction) : `mc admin config set <alias> api cors_allow_origin="https://app.exemple.bj"` puis redémarrer.
- Vérifier après application : depuis le navigateur, ajouter une pièce dans « Devenir conducteur » ; en cas d'échec la console affiche « blocked by CORS policy ».
- Le site n'envoie pas d'en-tête `Content-Security-Policy` : aucune directive `connect-src` n'est à ajouter. Si une CSP est introduite plus tard, y autoriser le domaine du stockage.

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
