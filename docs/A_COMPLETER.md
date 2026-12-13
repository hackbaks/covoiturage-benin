# Ce qu'il reste à fournir, puis déployer

> Pour une **démonstration** sans aucune vraie clé (tout en sandbox), voir `docs/DEMO.md` et `infra/docker/demo.env.example`.

Tout le code est terminé. Il reste **trois choses qui ne peuvent venir que de vous** : les clés des services, les textes juridiques, et le déploiement. La commande `pnpm launch:check` (ou `node scripts/launch-check.mjs`) liste ce qui manque à l'instant T, sans rien modifier.

## 1. Les clés et réglages des services (fichier `infra/docker/prod.env`)
Copiez `infra/docker/prod.env.example` en `infra/docker/prod.env` (droits 600, jamais dans le dépôt) et renseignez :

| Service | Variables | Où l'obtenir |
|---|---|---|
| Domaines | `API_DOMAIN`, `ADMIN_DOMAIN`, `WEB_DOMAIN`, `PUBLIC_BASE_URL`, `CORS_ORIGINS` | votre nom de domaine (3 sous-domaines distincts, DNS vers le serveur) |
| Base de données | `POSTGRES_PASSWORD` | `openssl rand -hex 24` |
| Sessions | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (distincts, 32 caractères minimum) | `openssl rand -hex 32` (deux fois) |
| **SMS : Twilio** | `SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, et **un** expéditeur : `TWILIO_MESSAGING_SERVICE_SID` ou `TWILIO_FROM` | console Twilio. Déclarez aussi, dans Twilio, l'adresse des SMS entrants : `https://<API_DOMAIN>/api/v1/sms/twilio/inbound` (pour « STOP ») |
| **Paiement : FedaPay** | `PAYMENT_PROVIDER=fedapay`, `FEDAPAY_ENV` (`sandbox` pour essayer, `live` ensuite), `FEDAPAY_SECRET_KEY`, `FEDAPAY_WEBHOOK_SECRET` | tableau de bord FedaPay. Webhook à déclarer : `https://<API_DOMAIN>/api/v1/payments/webhooks/fedapay` (événements `transaction.*`) |
| E-mail | `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` ; **`CONTACT_EMAIL`** = la boîte qui reçoit le formulaire de contact du site | Resend, avec un domaine d'expédition vérifié. Sans `EMAIL_PROVIDER=resend`, le formulaire de contact répond « indisponible » ou ne fait que journaliser |
| Cartes | `MAPS_PROVIDER=google`, `GOOGLE_MAPS_API_KEY` | Google Cloud (restreindre la clé à votre domaine) |
| Stockage des pièces | `S3_ENDPOINT` (**adresse publique**), `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` (autres que `minioadmin`) | votre hébergeur S3 ; règle CORS décrite dans `docs/DEPLOIEMENT.md` |
| Notifications push | `PUSH_PROVIDER=expo`, `EXPO_ACCESS_TOKEN` (facultatif) | Expo |
| Alertes d'erreurs (facultatif) | `ALERT_WEBHOOK_URL` | un webhook Slack, Discord ou Mattermost |

## 2. Les textes de loi
Les textes que l'utilisateur accepte sont dans **un seul fichier** : `apps/api/src/legal/legal.constants.ts` (conditions, confidentialité, charte du conducteur). Le site, la PWA et l'application mobile affichent tous ce texte-là.
1. Remplacez les passages entre crochets `[ … ]` par le texte validé par votre avocat.
2. Changez le numéro de version (`LEGAL_VERSIONS`, par exemple `2.0`) : chaque utilisateur devra accepter la nouvelle version.
3. Complétez aussi les deux pages d'information du site dans `apps/web/src/data/legal-site.ts` : **mentions légales** (société, RCCM, IFU, adresse, hébergeur, contact) et **politique de cookies** (adresse de contact).
4. Passez `LEGAL_TEXTS_VALIDATED=true` dans `prod.env`. Tant que ce n'est pas fait, l'API **refuse de démarrer en production** (volontairement), et le site affiche « Version provisoire ». Un texte contenant encore un `[ … ]` n'est jamais présenté comme validé, même avec ce réglage.

## 3. Déployer
Sur un serveur Linux (Ubuntu récent) :
```bash
./infra/scripts/bootstrap-server.sh        # une fois : Docker, pare-feu, utilisateur dédié
cp infra/docker/prod.env.example infra/docker/prod.env   # puis le remplir (section 1)
./infra/scripts/preflight.sh               # refuse toute configuration incomplète ou dangereuse
./infra/scripts/deploy.sh --build          # sauvegarde, construction, migrations, démarrage, vérification, retour arrière si besoin
./infra/scripts/create-admin.sh +229XXXXXXXX   # premier administrateur
./infra/scripts/smoke.sh                   # vérification externe
```
Détail et dépannage : `docs/DEPLOIEMENT.md`. Pour les mises à jour automatiques à chaque nouvelle version de `main`, installez l'agent : `infra/ci/README.md`.

## 4. Hors du code (à lancer en parallèle, ils sont les plus longs)
Société et formalités auprès de l'APDP · relecture des textes par un avocat · assurance des passagers (réponse écrite des assureurs avant ouverture) · disponibilité de la marque YENAWA (OAPI) · taux de commission et plafond de participation aux frais · essais réels avec FedaPay, Twilio (envoi vers +229, MTN et Moov) et Resend · publication sur les stores (comptes Apple et Google) · test d'intrusion par un tiers.
