# Agent d'intégration continue (remplace GitHub Actions)

Un script Node sans dépendance (`agent.mjs`) qui fait ce que faisait le workflow GitHub, sur **votre** machine ou votre serveur : aucun abonnement, aucune minute facturée, aucun service tiers. Les workflows GitHub sont conservés en lancement manuel seulement.

## Ce qu'il fait à chaque exécution
Pour un commit donné : copie propre du code, puis, dans l'ordre :

| Étape | Contenu | Bloquante |
|---|---|---|
| `install` | `pnpm install --frozen-lockfile` | oui |
| `prisma-generate`, `prisma-migrate` | client Prisma, migrations sur la base de test | oui (la 2e demande une base) |
| `lint`, `typecheck` | tout le monorepo | oui |
| `test` | unitaires **et intégration** sur PostgreSQL/PostGIS (dont le contrôle d'accès de toutes les routes) | oui |
| `build` | API, site/PWA, console | oui |
| `infra-scripts` | scripts de déploiement (82 vérifications, sans Docker) | oui |
| `mobile` | `npm ci`, types, tests de l'application mobile | oui |
| `audit` | `pnpm audit` niveau **critique** | oui |
| `audit-high` | idem niveau haute | information |
| `docker` | construit les trois images | information (sautée sans Docker) |
| `launch-check` | ce qu'il reste à fournir avant le lancement | information |

Résultat : `.ci/reports/<commit>/index.html` (lisible dans un navigateur), `report.md`, `result.json` et **un journal par étape**. Code de sortie 0 si tout est bon, 1 sinon.

La base de test : `CI_DATABASE_URL` si elle est définie, sinon un conteneur PostGIS temporaire (Docker), supprimé à la fin. Sans l'un ni l'autre, les tests d'intégration sont **sautés** et le rapport l'écrit en toutes lettres.

## Utilisation
```bash
node infra/ci/agent.mjs stages                 # liste des étapes
node infra/ci/agent.mjs run                    # exécute le commit courant (HEAD) du dépôt local
node infra/ci/agent.mjs run --ref main --only lint,typecheck,test
node infra/ci/agent.mjs run --repo https://github.com/AuroraAgenceBJ/covoiturage-benin.git --ref main
node infra/ci/agent.mjs status                 # dernier résultat par branche
```
Raccourcis : `pnpm ci`, `pnpm ci:watch`, `pnpm ci:test` (tests de l'agent), `pnpm launch:check`.

## En continu (remplace le déclenchement automatique de GitHub)
**Mode sondage** (le plus simple, aucune adresse à ouvrir) : vérifie le dépôt toutes les 60 s et exécute chaque nouveau commit des branches suivies.
```bash
node infra/ci/agent.mjs watch --branches main,develop --interval 60 --deploy
```
**Mode webhook** : écoute `POST /hook` (signature GitHub/Gitea/Forgejo `X-Hub-Signature-256` ou jeton GitLab, secret `CI_WEBHOOK_SECRET` de 16 caractères minimum, comparaison à temps constant). `GET /` affiche l'état, `GET /badge/main.svg` un badge. Il écoute sur `127.0.0.1` par défaut : exposez-le par le serveur web (Caddy) si besoin.
```bash
CI_WEBHOOK_SECRET=... node infra/ci/agent.mjs serve --port 9100 --branches main --deploy
```
**Comme service** : `infra/ci/yenawa-ci.service` (systemd) et `infra/ci/yenawa-ci.env.example`.

Les exécutions sont mises en file une par une (jamais deux en même temps) ; un nouveau commit d'une branche remplace celui qui attendait.

## Déploiement automatique (option `--deploy`)
Seulement si **tout est vert** et seulement pour la branche **main** : l'agent extrait le commit dans `CI_DEPLOY_DIR` (le dépôt installé sur ce serveur) puis lance `infra/scripts/deploy.sh --build` : contrôle de configuration, sauvegarde de la base, construction des images **sur le serveur**, migrations, attente de la santé, vérification, et **retour arrière automatique** en cas d'échec. Commande personnalisable avec `CI_DEPLOY_CMD`. Sans `CI_DEPLOY_DIR`, le déploiement est ignoré (et le dit).

## Notifications
`CI_NOTIFY_URL` : un message à chaque exécution (réussie, échec avec les étapes en cause, déploiement) vers Slack, Discord, Mattermost ou tout webhook JSON.

## Ce que l'agent ne fait pas
Il ne protège pas les branches (GitHub bloquait la fusion tant que la CI était rouge ; ici, c'est à vous de ne fusionner que sur vert, ou de déployer avec `--deploy` qui l'impose). Il ne tourne pas dans un conteneur isolé : il exécute le code du dépôt avec les droits de son utilisateur. **Ne l'activez que sur un dépôt de confiance**, avec un utilisateur dédié sans accès aux secrets de production (la base de test est distincte de celle de production).
