# Serveur de démonstration (tout en sandbox)

Un serveur pour **montrer et tester le parcours complet** sans vrai service : aucun argent réel, aucun SMS livré, aucune clé de production. Il tourne avec le même code que la production, en `DEMO_MODE=true`. **Il n'est pas fait pour de vrais utilisateurs** : le code de connexion est public.

La version de production d'avant est conservée telle quelle sur la branche `claude/production-v1`.

## Ce qui est en sandbox
| Service | En démonstration | Ce qu'il vous faut |
|---|---|---|
| Paiement | **FedaPay sandbox** (`FEDAPAY_ENV=sandbox`) : le parcours de paiement et le webhook sont réels, l'argent ne l'est pas | clés de **test** du tableau de bord FedaPay (`sk_sandbox_…`, secret de webhook `wh_sandbox_…`) |
| SMS | **Twilio, identifiants de test** : la requête est validée, aucun SMS n'est envoyé ni facturé (expéditeur de test `+15005550006`) | Account SID et Auth Token **de test** (console Twilio, « Test credentials ») |
| Connexion | code fixe `DEMO_OTP_CODE` pour les numéros de `DEMO_OTP_PHONES` (`*` = tous) : on se connecte sans recevoir de SMS | rien |
| E-mail | **Resend**, expéditeur de test `onboarding@resend.dev` : n'envoie qu'à l'adresse de **votre** compte Resend | clé Resend ; `CONTACT_EMAIL` = l'adresse de votre compte Resend |
| Cartes | simulées (`MAPS_PROVIDER=stub`) | rien |
| Notifications push | simulées (journal) | rien |
| Stockage des pièces | **MinIO** démarré avec le reste (aucun compte S3) | 2 valeurs de votre choix pour l'accès |
| Textes juridiques | provisoires, affichés comme tels | rien |

## Mise en place (serveur Linux, Docker)
1. **DNS** : 4 noms vers le serveur : `API_DOMAIN`, `ADMIN_DOMAIN`, `WEB_DOMAIN`, `S3_DOMAIN` (ex. `api.demo.…`, `admin.demo.…`, `app.demo.…`, `fichiers.demo.…`).
2. `git checkout claude/demo-sandbox`, puis `./infra/scripts/bootstrap-server.sh` (une fois).
3. `cp infra/docker/demo.env.example infra/docker/prod.env` (droits 600), et le remplir : domaines, mots de passe (`openssl rand -hex 24` / `-hex 32`), clés **de test** FedaPay et Twilio, clé Resend, accès du stockage. `S3_ENDPOINT` doit valoir `https://<S3_DOMAIN>`.
4. `./infra/scripts/preflight.sh` : refuse toute incohérence (FedaPay live avec la démo, code de connexion invalide, domaines d'exemple…).
5. `./infra/scripts/deploy.sh --build` : sauvegarde, construction sur le serveur, migrations, démarrage, vérification (retour arrière automatique si échec). Le stockage MinIO est ajouté tout seul.
6. `./infra/scripts/seed-demo.sh` : crée Kofi (conducteur vérifié, avec véhicule), Awa (passagère), Admin (console) et un trajet Cotonou → Porto-Novo demain 07h30. À relancer avant chaque démonstration (le trajet de la veille est passé).
7. Chez FedaPay (mode test) : webhook `https://<API_DOMAIN>/api/v1/payments/webhooks/fedapay`, événements `transaction.*`.

Le site, la PWA et la console affichent un **bandeau « Démonstration »**, et l'écran de connexion rappelle les comptes de test et le code.

## Comptes de test (code `DEMO_OTP_CODE`)
| Compte | Numéro | Où |
|---|---|---|
| Awa, passagère | `+22901000002` | PWA `https://<WEB_DOMAIN>/app` |
| Kofi, conducteur | `+22901000001` | PWA, dans un autre navigateur |
| Admin | `+22901000003` | console `https://<ADMIN_DOMAIN>` |
Avec `DEMO_OTP_PHONES=*`, n'importe quel numéro peut aussi créer son compte et refaire l'inscription complète.

## Scénario de démonstration (flux complet)
1. Awa : connexion, première prise de contact (acceptation des conditions), recherche du trajet de demain, détail.
2. Awa : réservation, puis **paiement FedaPay sandbox** (numéros de test : voir la documentation FedaPay, mode test).
3. Kofi (autre navigateur) : onglet Conduire, accepter la demande ; le jour du trajet : démarrer, terminer.
4. Awa : messages, avis, reçu, export de ses données, urgence (SOS).
5. Admin (console) : tableau de bord, dossiers conducteurs, finance, journal d'audit.
6. Inscription d'un nouveau conducteur : candidature, envoi des pièces (stockage MinIO), validation par l'Admin.

## Sécurité du serveur de démonstration
- `DEMO_MODE` est **refusé** par l'API avec FedaPay `live`, et par le contrôle `preflight.sh`. Sans `DEMO_MODE`, un `DEMO_OTP_CODE` est refusé (au démarrage de l'API et par `preflight.sh`).
- Le code de connexion est public : n'y mettez **aucune donnée réelle** et ne réutilisez aucun secret de production.
- Pour restreindre l'accès aux seules personnes invitées, mettez le serveur derrière un accès protégé de votre hébergeur ou un VPN.

## Passer en vraie production plus tard
Ne réutilisez pas ce serveur. Sur un serveur de production : branche `main`, `prod.env.example`, vraies clés (`docs/A_COMPLETER.md`), `LEGAL_TEXTS_VALIDATED=true`.

## Ce qui n'a pas été vérifié
Le profil a été essayé ici avec l'API en `NODE_ENV=production` (démarrage accepté avec une configuration toute en sandbox, refus sans `DEMO_MODE`, connexion par code fixe, première prise de contact, accueil) et la configuration Docker validée (`docker compose config`). **Jamais lancé avec Docker** (pas de moteur Docker ici), donc ni l'image MinIO, ni sa vérification de santé, ni la création du bucket, ni l'envoi d'une pièce, ni un paiement FedaPay sandbox, ni l'envoi Twilio de test, ni Resend n'ont été exercés pour de vrai.
