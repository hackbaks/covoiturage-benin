# Tester le projet en local

Pour essayer l'application web (PWA), l'API et le back-office sur ta machine, avec des données de démonstration. **Rien ici ne touche de vrai argent ni de vrais SMS.**

## Ce qu'il te faut
- **Node.js 20 ou 22** et **pnpm 10** (`corepack enable` suffit).
- **Docker** (pour PostgreSQL/PostGIS, Redis, MinIO). Sans Docker, installe PostgreSQL 16 avec PostGIS à la main et adapte `DATABASE_URL`.

## Démarrage (5 commandes)
```bash
pnpm install
cp .env.example apps/api/.env             # valeurs de développement prêtes à l'emploi
pnpm infra:up                             # PostgreSQL (port 5433), Redis, MinIO, Mailpit
pnpm --filter @covoiturage/api prisma:deploy
pnpm --filter @covoiturage/api seed:demo  # trois comptes et un trajet Cotonou → Porto-Novo demain 07h30
```
Puis, dans un terminal séparé :
```bash
pnpm dev                                  # API :3000, back-office :3001, site et PWA :3002
```

| Quoi | Adresse |
|---|---|
| **Application web (PWA)** | http://localhost:3002/app |
| Site public | http://localhost:3002 |
| Back-office | http://localhost:3001 |
| API (documentation interactive) | http://localhost:3000/api/docs |
| Boîte mail de développement | http://localhost:8025 |

## Se connecter
La connexion se fait par **code reçu par SMS**. En local le SMS n'est pas envoyé : **le code s'affiche dans le terminal de l'API** (ligne contenant 6 chiffres).

| Compte | Numéro | Rôle |
|---|---|---|
| Awa | `+22901000002` | passager |
| Kofi | `+22901000001` | conducteur vérifié, avec un véhicule |
| Admin | `+22901000003` | super-administrateur (back-office) |

Au premier passage, l'écran « Fais connaissance » demande d'accepter les conditions : coche la case et continue. Les codes sont limités à 5 demandes par heure et par numéro.

## Parcours à essayer
1. **Passager (Awa)** : détail du trajet de démonstration → « Continuer vers le paiement » → payer (paiement **simulé**, un numéro finissant par `0000` est refusé pour tester l'échec) → la réservation apparaît dans « Réservations ».
2. **Conducteur (Kofi)**, dans un autre navigateur : onglet « Conduire » → le trajet → accepter la demande → démarrer, terminer.
3. **Messages**, **annulation**, **avis**, **signalement**, **urgence (SOS)**, **notifications** : depuis la réservation et le profil.
4. **Administrateur** : http://localhost:3001 avec le compte Admin.

Installer la PWA sur téléphone demande HTTPS (voir `docs/DEPLOIEMENT.md`) ; en local, ouvre-la simplement dans le navigateur, en réduisant la fenêtre pour voir la version téléphone.

## Essayer le paiement FedaPay (sandbox)
Nécessite un **compte FedaPay en mode test** (clés de test). Dans `apps/api/.env` :
```
PAYMENT_PROVIDER=fedapay
FEDAPAY_ENV=sandbox
FEDAPAY_SECRET_KEY=sk_sandbox_...        # clé secrète de test
FEDAPAY_WEBHOOK_SECRET=wh_sandbox_...    # secret du point de terminaison de test
```
En développement, le sandbox est autorisé. Le **webhook** exige une adresse publique : expose l'API avec un tunnel (ex. `cloudflared` ou `ngrok`) et déclare `https://<tunnel>/api/v1/payments/webhooks/fedapay` (événements `transaction.*`) dans le tableau de bord FedaPay. Sans webhook, le rapprochement automatique (chaque minute) règle quand même les paiements. **Le connecteur n'a jamais parlé à FedaPay** : les écarts éventuels sont attendus, voir la liste « À valider en sandbox » de `docs/PAIEMENTS.md` § 4 bis.

## Essayer l'envoi d'e-mails (Resend)
`EMAIL_PROVIDER=resend`, `RESEND_API_KEY=re_...`, `EMAIL_FROM="Covoiturage <no-reply@ton-domaine-verifie>"` (le domaine doit être vérifié chez Resend). L'e-mail est désactivé par défaut pour chaque utilisateur (`allowEmail`).

## Lancer les tests
```bash
pnpm --filter @covoiturage/web test            # ≈ 585 tests de la PWA
pnpm --filter @covoiturage/design-system test
cd apps/api && npx jest src                    # ≈ 500 tests unitaires
cd apps/api && RUN_DB_TESTS=1 npx jest test --runInBand   # ≈ 350 tests d'intégration (base de `pnpm infra:up`)
cd apps/mobile && npm install && npx tsc --noEmit && npx jest
bash infra/scripts/test/run.sh                 # 78 vérifications des scripts de déploiement
```
Pour les tests d'intégration, `DATABASE_URL` doit pointer la base locale (`postgresql://covoiturage:covoiturage@localhost:5433/covoiturage?schema=public`).

## Problèmes fréquents
- **Le site affiche une erreur au lancement** : l'API n'est pas démarrée ou n'écoute pas sur `:3000` (`API_URL` du site vaut `http://localhost:3000/api/v1` par défaut).
- **« Trop de demandes de code »** : attends une heure, ou vide la table `OtpRequest` de la base locale.
- **Port déjà utilisé** : 3000 (API), 3001 (back-office), 3002 (site), 5433 (base), 6379 (Redis).
- **Les pièces d'identité ne s'envoient pas depuis le navigateur** : MinIO doit autoriser l'origine du site (règle CORS, voir `docs/DEPLOIEMENT.md`) ; sans elle l'écran affiche « L'envoi du fichier a échoué ».

## Ce qui a été vérifié, et ce qui ne l'est pas
- Vérifié automatiquement : tous les tests ci-dessus ; un parcours réel **connexion par code → réservation → paiement simulé** du site contre l'API et une vraie base PostgreSQL/PostGIS.
- **Jamais essayé** : sur un vrai téléphone (Android, iOS), l'application mobile sur appareil, les images Docker de production, FedaPay et Resend réels, un envoi de SMS réel.
