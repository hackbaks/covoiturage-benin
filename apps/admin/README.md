# Back-office (Next.js)

Interface d'administration : vérification des conducteurs, utilisateurs, trajets, signalements, urgences,
comportements inhabituels, avis, exports, paramètres, administrateurs, journal d'audit. En français.

## Lancer

```bash
pnpm infra:up                                            # base, Redis…
pnpm --filter @covoiturage/api prisma:deploy
pnpm --filter @covoiturage/api admin:create +22901XXXXXXXX   # premier super-administrateur
pnpm --filter @covoiturage/api dev                       # API  : http://localhost:3000
pnpm --filter @covoiturage/admin dev                     # back-office : http://localhost:3001
```
En développement le code SMS s'affiche dans le journal de l'API (`[SMS simulé] …`).

## Principes de sécurité

- **Le navigateur ne parle jamais à l'API.** Il parle au serveur Next (BFF) ; les jetons sont dans des cookies
  `HttpOnly`, `SameSite=Strict`, `Secure` en production : aucun script de la page ne peut les lire.
- **Jeton rafraîchi sans bruit** par le middleware (rotation du jeton de rafraîchissement). Une session
  d'administration dure au plus **12 h** ; l'API exige ensuite une nouvelle connexion par SMS.
- **Les droits sont appliqués par l'API** (rôle vérifié à chaque requête). Le menu et les pages masquent ce qui
  est interdit pour le confort, mais un lien masqué n'est pas une protection.
- **CSP à nonce** (aucun script en ligne non signé, pas de cadre), `nosniff`, `Referrer-Policy: no-referrer`,
  HSTS en production, pages jamais mises en cache.
- **Actions sensibles** : confirmation avant envoi, bouton désactivé pendant l'envoi (pas de double soumission),
  motif obligatoire pour suspendre/refuser, chaque action est journalisée côté API.
- **Messages d'erreur** : jamais de trace technique ; les filtres d'URL invalides sont ignorés.

## Déploiement : reverse proxy obligatoire

Le back-office doit se trouver **derrière un reverse proxy de confiance** (Caddy, Nginx…). Il transmet l'adresse du
visiteur à l'API pour que les limites de débit (envoi de codes SMS, tentatives) s'appliquent à chaque visiteur et non
à ce serveur.

Un proxy classique **ajoute** l'adresse qu'il voit à la fin de `X-Forwarded-For` : tout ce qui est à gauche vient du
visiteur et peut être forgé. Le back-office lit donc l'adresse **en partant de la droite**, selon le nombre de proxys de
confiance (`TRUSTED_PROXY_HOPS`, 1 par défaut ; ne jamais lire l'entrée de gauche). Ne l'exposez jamais sans proxy.
Les limites par numéro de téléphone (5 codes par heure, 5 essais par code) restent appliquées par l'API quoi qu'il arrive.
Côté API, définir `TRUST_PROXY=1`.

| Variable (serveur uniquement) | Rôle | Défaut |
|---|---|---|
| `API_URL` | Adresse de l'API | `http://localhost:3000/api/v1` |
| `TRUSTED_PROXY_HOPS` | Proxys de confiance devant le back-office | `1` |

## Vérifications

```bash
pnpm --filter @covoiturage/admin test        # tests unitaires (54)
pnpm --filter @covoiturage/admin typecheck && pnpm --filter @covoiturage/admin lint
```

Test de bout en bout (API et back-office réellement lancés : connexion par SMS, cookies, 13 sections, rafraîchissement,
messages, export, déconnexion, limites par visiteur) :

```bash
ADMIN_URL=http://localhost:3001 API_URL=http://localhost:3000/api/v1 \
ADMIN_PHONE=+22900000002 OTHER_PHONE=+22900000006 API_LOG=/chemin/api.log \
node apps/admin/scripts/smoke.mjs
```
Prérequis : `ADMIN_PHONE` est super-administrateur, `OTHER_PHONE` n'a aucun rôle (utiliser un numéro neuf à chaque
exécution : la limite est de 5 codes par heure et par numéro), l'API tourne en `NODE_ENV=development` avec
`TRUST_PROXY=1` et son journal est redirigé vers `API_LOG`.
