# Déploiement et exploitation

## Architecture cible (serveur unique)
Caddy (HTTPS automatique) → API NestJS + back-office Next.js + site public / application web installable (PWA) ; PostgreSQL/PostGIS et Redis en réseau interne.
Fichier : `infra/docker/docker-compose.prod.yml`. Les images peuvent être construites sur le serveur (`deploy.sh --build`, recommandé : ni registre ni GitHub) ou publiées sur GHCR par le workflow « Publication » (lancement manuel) (étiquette `vX.Y.Z`).

## État de préparation (à lire en premier)
| Cas | Possible aujourd'hui ? |
|---|---|
| **Préproduction** (données fictives, paiements simulés ou FedaPay sandbox, textes provisoires) | **Oui**, avec `ALLOW_SIMULATED_PAYMENTS=true` et `ALLOW_DRAFT_LEGAL_TEXTS=true` (voir ci-dessous) |
| **Production ouverte au public** | **Pas encore.** Il faut : (1) un compte FedaPay **réel et validé** (`PAYMENT_PROVIDER=fedapay`, `FEDAPAY_ENV=live`), après validation du connecteur **en sandbox** (liste dans `docs/PAIEMENTS.md` § 4 bis : le connecteur n'a jamais parlé à FedaPay) ; (2) les textes juridiques validés (`LEGAL_TEXTS_VALIDATED=true`) ; (3) le webhook déclaré chez FedaPay. Voir `STATE.md` § 4.1 |

Les scripts ci-dessous ont été **testés sans Docker** (faux `docker`, faux serveur HTTP : `bash infra/scripts/test/run.sh`, 78 vérifications) et le compose est validé par `docker compose config`. **Les images n'ont jamais été lancées de bout en bout** : le premier vrai déploiement en préproduction reste l'essai décisif.

## Scripts d'exploitation (`infra/scripts/`)
| Script | Rôle |
|---|---|
| `bootstrap-server.sh [--dry-run]` | Serveur Ubuntu neuf : Docker, pare-feu (SSH, 80, 443), mises à jour de sécurité, rotation des journaux, sauvegarde quotidienne et contrôle horaire (cron). `--dry-run` affiche le plan sans rien modifier |
| `preflight.sh [fichier.env]` | Refuse une configuration incomplète ou dangereuse (exemples non remplacés, secrets courts, fournisseurs interdits, domaines, CORS, paiement, textes juridiques). Le fichier est lu, jamais exécuté |
| `deploy.sh --tag vX.Y.Z` ou `--build` | Contrôle → sauvegarde → images → migrations → démarrage → attente de la santé → vérification externe, avec **retour arrière automatique** vers la version précédente en cas d'échec |
| `smoke.sh` | Vérification externe en lecture seule (santé de l'API, back-office, PWA, service worker, relais) ; utilisable comme sonde |
| `create-admin.sh +229…` | Crée le premier super-administrateur |
| `backup.sh` | Sauvegarde compressée et contrôlée ; copie hors serveur si `BACKUP_REMOTE` est défini (rclone) |
| `restore.sh fichier` | Restaure dans une base **vide** (refuse une base déjà remplie sauf `FORCE_RESTORE=yes`) |
| `verify-backup.sh [fichier]` | Prouve qu'une sauvegarde est restaurable, dans une base jetable, sans toucher à la production |

## Première mise en service (de zéro à une préproduction en ligne)
1. **Serveur** Ubuntu 22.04/24.04 (2 vCPU, 4 Go de RAM, 40 Go de disque au minimum). Cloner le dépôt, puis `sudo ./infra/scripts/bootstrap-server.sh --dry-run`, lire, puis sans `--dry-run`.
2. **DNS** : trois enregistrements (`API_DOMAIN`, `ADMIN_DOMAIN`, `WEB_DOMAIN`) vers le serveur, **avant** le premier démarrage (Caddy obtient les certificats au premier accès). Ports 80/443 ouverts, le reste fermé.
3. `cp infra/docker/prod.env.example infra/docker/prod.env && chmod 600 infra/docker/prod.env`, puis remplir **toutes** les valeurs (secrets : `openssl rand -hex 32`, mot de passe de base : `openssl rand -hex 24`). Le fichier est ignoré par git. Préproduction : `PAYMENT_PROVIDER=stub`, `ALLOW_SIMULATED_PAYMENTS=true`, `ALLOW_DRAFT_LEGAL_TEXTS=true`.
4. `./infra/scripts/preflight.sh` : corriger jusqu'à « Configuration valide ».
5. `./infra/scripts/deploy.sh --build` (images construites sur le serveur, sans GitHub ni registre) **ou** `./infra/scripts/deploy.sh --tag vX.Y.Z` (images publiées par le workflow « Publication »).
6. `./infra/scripts/create-admin.sh +229XXXXXXXXXX`, puis se connecter au back-office par code SMS.
7. Appliquer la règle CORS du stockage (section suivante), puis dérouler la liste de contrôle de préproduction (en bas).

## Mise à jour et retour arrière
- `./infra/scripts/deploy.sh --tag vX.Y.Z` (ou `--build` après un `git pull`). La sauvegarde est faite avant ; l'ancienne version reste en mémoire (`.deploy/current-tag`) ; l'historique est dans `.deploy/history.log`.
- Si les services ne deviennent pas sains ou si `smoke.sh` échoue, le script **revient tout seul** à la version précédente et le dit.
- Le retour arrière remet l'ancien code ; il **n'annule pas** une migration de base déjà appliquée. Écrire les migrations de façon rétro-compatible (ajouter avant de supprimer). En dernier recours : `restore.sh` de la sauvegarde indiquée par le déploiement, dans une base vide.
- L'API s'arrête proprement (SIGTERM, 30 s) ; une coupure de quelques secondes pendant le redémarrage est normale (pas de déploiement sans interruption).

## Sauvegardes
- **Quotidienne** : installée par `bootstrap-server.sh` (02:15 UTC, journal `/var/log/covoiturage-backup.log`, 14 jours conservés en local).
- **Hors du serveur (indispensable)** : une sauvegarde sur le même disque ne protège pas d'une perte du serveur. Installer `rclone`, configurer une destination (stockage objet d'un autre fournisseur), et mettre `BACKUP_REMOTE=nom:chemin` dans `/etc/covoiturage.env`. Sans lui, `backup.sh` avertit à chaque exécution.
- **Preuve** : `./infra/scripts/verify-backup.sh` chaque mois, et une fois avant l'ouverture. Une sauvegarde jamais restaurée n'est pas une sauvegarde.
- Les pièces des conducteurs sont dans le stockage S3 : activer le versionnage et la réplication côté fournisseur.

## Surveillance
- `/api/v1/health/live` (vivacité) et `/api/v1/health/ready` (503 si la base est injoignable).
- **Contrôle horaire** installé par `bootstrap-server.sh` (`smoke.sh`) ; un échec est écrit dans le journal système (`journalctl -t covoiturage`).
- **Sonde externe** (à mettre en place à la main, gratuite chez plusieurs fournisseurs) : interroger `https://API_DOMAIN/api/v1/health/ready` et `https://WEB_DOMAIN/hors-ligne` toutes les minutes, avec alerte SMS ou e-mail. Ce serveur ne peut pas signaler qu'il est lui-même éteint.
- Journaux JSON (pino) : `docker compose -f infra/docker/docker-compose.prod.yml --env-file infra/docker/prod.env logs -f api`. Les numéros et codes OTP n'y figurent pas. Rotation : 5 fichiers de 10 Mo par service.
- Le suivi d'erreurs (Sentry ou équivalent) **n'est pas intégré** : à brancher une fois l'outil choisi.

## Envoi des pièces depuis la PWA (CORS du stockage)

La politique de sécurité des contenus (CSP) du site n'autorise le navigateur à parler qu'à lui-même et au stockage : l'origine du stockage vient de `S3_ENDPOINT` (transmise au conteneur `web` sous le nom `STORAGE_ORIGIN`). **`S3_ENDPOINT` doit donc être l'adresse publique du stockage, celle des adresses signées**, sinon l'envoi des pièces et l'affichage des photos sont bloqués par le navigateur.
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
- **Fournisseur SMS** : `SMS_PROVIDER=twilio` (recommandé) envoie par l'API Programmable Messaging de Twilio : `TWILIO_ACCOUNT_SID` (AC…), `TWILIO_AUTH_TOKEN` et **un seul** expéditeur, `TWILIO_MESSAGING_SERVICE_SID` (MG…) ou `TWILIO_FROM` (numéro, ou identifiant alphanumérique de 11 caractères au plus). Vérifier chez Twilio, pour le Bénin (+229), les pays d'envoi autorisés, la disponibilité d'un identifiant alphanumérique (souvent à faire enregistrer) et la délivrabilité vers MTN et Moov avant tout lancement : **jamais essayé avec un vrai compte**. `SMS_PROVIDER=http` reste disponible pour un agrégateur local (JSON `{to, from, text}`, jeton Bearer ; adapter `apps/api/src/sms/http-sms.provider.ts` à son contrat).
- Numéros d'urgence, barème de participation et seuils anti-abus (voir README) : valeurs de départ à faire valider.
- Les images Docker et le compose de production **n'ont pas été exécutés** dans l'environnement de développement (aucun démon Docker disponible) : premier essai à faire en préproduction. Les scripts, eux, sont testés avec un faux Docker (`bash infra/scripts/test/run.sh`).

## Préproduction : liste de contrôle
Environnement identique à la production, avec des données fictives, avant toute ouverture publique.

**Secrets à fournir** (voir `infra/docker/prod.env.example`) : `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (32 caractères minimum, distincts), `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` (ou `SMS_API_URL` / `SMS_API_KEY` avec `SMS_PROVIDER=http`), `GOOGLE_MAPS_API_KEY`, `S3_ACCESS_KEY` / `S3_SECRET_KEY` (autres que `minioadmin`), `EXPO_ACCESS_TOKEN` (facultatif).

**Parcours à dérouler et cocher**
1. `./infra/scripts/deploy.sh --build` : tous les services « healthy » et `smoke.sh` vert (`/api/v1/health/ready` en 200).
2. Créer un super-administrateur ; se connecter au back-office par SMS réel.
3. Mobile (build EAS interne) : inscription, profil, candidature conducteur avec pièces (envoi vers S3 réel), validation dans le back-office.
4. Publier un trajet, le trouver à la recherche, réserver, accepter, discuter, noter.
5. SOS avec et sans GPS : l'alerte apparaît dans « Urgences ».
6. Suppression de compte ; vérifier la purge (`RetentionService`) dans les journaux le lendemain.
7. `backup.sh`, puis `verify-backup.sh` (et `restore.sh` sur une autre machine, base vide).
8. `k6 run -e BASE_URL=… infra/k6/smoke-load.js`.
9. Arrêt/redémarrage du serveur : reprise sans intervention.

Les points 1 et 8 sont les premiers essais réels des images Docker. Préproduction : `PAYMENT_PROVIDER=stub` + `ALLOW_SIMULATED_PAYMENTS=true` ; l'API journalise « PAIEMENTS SIMULÉS » au démarrage et `preflight.sh` l'affiche en avertissement.
