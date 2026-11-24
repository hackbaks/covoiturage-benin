# Sécurité et fiabilité de l'API : fait et non fait

Document technique (spécification 14 de `FEATURES.md`). Il décrit l'état du code, pas une certification : l'audit de sécurité
indépendant, le test d'intrusion et les validations juridiques relèvent de professionnels.

## Fait dans le code

| Sujet | État |
|---|---|
| Double paiement | Clé d'idempotence obligatoire (`Idempotency-Key`), ligne `Payment` à clé unique comme verrou, index unique partiel : un seul paiement actif par réservation. Testé avec 20 appels simultanés. |
| Complément de paiement | Jamais sans consentement : moyen de paiement, numéro et clé neuve fournis par le passager (changement de places, transfert vers un trajet plus cher). |
| Double réservation | Décrément conditionnel des places en une requête SQL (`seatsAvailable >= n`) dans la même transaction que le changement d'état. Testé : 200 demandes simultanées pour la dernière place, une seule gagne, aucun compteur négatif. |
| Annulations simultanées | Gardes d'état atomiques (`updateMany ... where status`) : une seule annulation s'applique, une seule file de remboursement. |
| Cohérence des statuts | Machines à états de réservation (`booking-rules.ts`), de trajet (`trip-rules.ts`), d'incident (`incident-rules.ts`) et de paiement (`money.ts`), testées par matrice complète. Aucun retour en arrière. |
| Reversements | Plafond `payout-guard.ts` : jamais plus que collecté ; reversement gelé pendant un litige ; traitement avec verrou de ligne et clé d'idempotence. |
| Résilience | Panne du prestataire de paiement : la réservation reste `AWAITING_PAYMENT`, expire sans prélèvement ; paiement resté « en cours » déclaré échoué par la reprise ; remboursements et reversements repris avec la même clé. |
| Limitation de débit | Garde global (120 requêtes par minute) et `@Throttle` serré sur l'authentification (OTP, rafraîchissement), le paiement, l'identité, les incidents, les dépôts de fichiers, les transferts, la suppression de compte. Un test (`src/common/throttle-audit.spec.ts`) échoue si l'un d'eux disparaît. |
| Journal d'audit | Table en écriture seule (déclencheur), toutes les actions d'administration, révélation d'un numéro (`USER_PHONE_REVEALED`), changement de paramètre avec motif. |
| Données personnelles | Numéros masqués par défaut pour l'équipe ; révélation par `POST /admin/users/:id/reveal-phone` (support, motif obligatoire, journalisée) ; incidents : jamais de téléphone ni de nom complet de l'autre partie. |
| Authentification d'administration | Rôles, ré-authentification périodique (`ADMIN_SESSION_MAX_HOURS`), y compris pour la lecture des incidents par l'équipe. |
| Tableau de sécurité | `GET /admin/security/summary` (super-administrateur) : échecs de paiement et payeurs récurrents, paiements bloqués, reversements gelés ou en échec, litiges, remboursements en échec, remplacements bloqués. |

## Hors du code (à faire en exploitation)

- **TLS** : terminé par le proxy ou le répartiteur de charge devant l'API (voir `docs/DEPLOIEMENT.md`) ; l'API doit tourner avec `TRUST_PROXY` correctement réglé. Aucun certificat n'est géré par l'application.
- **Chiffrement au repos** : non fait par l'application. À activer sur le volume de la base PostgreSQL et sur le stockage objet (chiffrement côté serveur du bucket, clés gérées par l'hébergeur). Les pièces d'identité et documents sont déjà dans un stockage privé, accessibles par liens signés de courte durée.
- **Rétention de 7 ans** : les paiements, remboursements, reversements, le grand livre et le journal d'audit ne sont jamais purgés par l'application (`privacy/retention.service.ts`). La sauvegarde de la base et sa durée de conservation restent à organiser.
- **Anonymisation après le délai légal** : non implémentée ; la durée et la méthode sont à fixer avec un conseil juridique.
- **Test d'intrusion, conformité APDP et RGPD** : non réalisés.
- **Supervision** : les anomalies du tableau de sécurité ne déclenchent pas d'alerte automatique (e-mail, SMS d'astreinte) ; il faut brancher une supervision externe sur les journaux et sur cette route.
- **Prestataires Mobile Money** : seuls le fournisseur de simulation existe (interdit en production). Le rapprochement avec le relevé du prestataire reste manuel (`docs/PAIEMENTS.md`).
- **E-mail** : aucun prestataire branché (voir `docs/NOTIFICATIONS.md`).
- **Détection automatique d'un conducteur absent** : non automatisée ; le support déclenche la recherche de remplacement. Un trajet jamais démarré reste clos 6 h après l'heure prévue avec remboursement intégral.

## Audit OWASP Top 10 (2021) : état au dernier passage

**Aucune application n'est « invulnérable »** : ceci est un contrôle du code contre les dix catégories, avec ce qui est vérifié par un test automatique, ce qui a été corrigé, et ce qui reste. Un test d'intrusion par un tiers reste à faire avant l'ouverture au public.

| Catégorie | État | Preuve ou action |
|---|---|---|
| **A01 Contrôle d'accès** | Vérifié par test | `apps/api/test/security-routes.http.integration.spec.ts` lit **toutes** les routes montées : sans jeton, 401 partout sauf une liste blanche de 12 routes publiques (connexion, santé, webhook signé, barèmes, textes légaux, lien de partage à jeton) ; un simple utilisateur reçoit 403 sur toutes les routes d'administration et du personnel ; les ressources d'autrui répondent 404. Une route ajoutée sans protection fait échouer le test. |
| **A02 Défaillances cryptographiques** | Conforme au code | Codes OTP et jetons de rafraîchissement stockés hachés (HMAC), comparaison à temps constant, aléa cryptographique ; JWT HS256 imposé ; cookies httpOnly, SameSite, Secure en production ; HSTS ; préflight refuse secrets courts, HTTP clair et valeurs d'exemple. |
| **A03 Injection** | Conforme au code | Toutes les requêtes SQL brutes passent par `Prisma.sql` (paramétrées) ; aucun `innerHTML`, `eval` ni `dangerouslySetInnerHTML` ; exports CSV neutralisés contre les formules ; validation stricte des entrées (liste blanche, champs inconnus refusés). |
| **A04 Conception non sûre** | Conforme au code | Limites de débit (par route et par numéro), clés d'idempotence sur les paiements, transactions pour remboursement et annulation, purge des données. |
| **A05 Mauvaise configuration** | **Corrigé** | La PWA n'avait pas de CSP : ajout d'une CSP à jeton (nonce) sur le site et la PWA (`apps/web/src/middleware.ts`, `lib/csp.ts`), déjà présente sur la console. Vérifié en navigateur : un script ou un gestionnaire injecté est bloqué, l'application fonctionne, aucune violation. Nouvelle variable `STORAGE_ORIGIN` (origine du stockage de fichiers, reprise de `S3_ENDPOINT`). Swagger absent en production, CORS limité, en-têtes helmet. |
| **A06 Composants vulnérables** | **Corrigé en grande partie** | `pnpm audit` : 18 alertes (1 critique, 7 hautes) ramenées à 3 (1 haute, 2 moyennes) : Next 15.5.29, Nest/Express à jour, surcharges `body-parser`, `qs`, `postcss`, `effect`, `fast-xml-parser`. **Restent** : `deepmerge-ts` (outil en ligne de commande de Prisma, build seulement) et `glob`/`minimatch` (sous `firebase-admin`, notifications FCM). À refaire à chaque version ; activer Dependabot ou équivalent. |
| **A07 Authentification** | **Corrigé** | Défaut trouvé : la PWA ne transmettait pas l'adresse IP du visiteur, donc l'API voyait **une seule IP pour tous les utilisateurs** (limites de débit partagées : blocage possible de la connexion de tous). Corrigé comme sur la console (`lib/client-ip.ts`, comptage depuis la droite, `TRUSTED_PROXY_HOPS`), testé. Codes à usage unique, tentatives limitées, 5 codes par heure et par numéro, rotation à usage unique des jetons de rafraîchissement. |
| **A08 Intégrité des logiciels et des données** | Conforme au code | Webhooks de paiement signés, SMS entrants Twilio signés (HMAC-SHA1) (HMAC) ; images Docker publiées avec actions épinglées par empreinte. **Corrigé** : le workflow CI n'a plus que le droit de lecture. GitHub Actions est remplacé par l'agent auto-hébergé `infra/ci/agent.mjs` (plus d'actions tierces à épingler) ; **à surveiller** : l'agent exécute le code du dépôt, à n'activer que sur un dépôt de confiance (voir `infra/ci/README.md`). |
| **A09 Journalisation et alertes** | Partiel | Journal d'audit des actions d'administration, en-tête d'autorisation et codes expurgés des journaux, numéros jamais journalisés. **Ajouté** : alertes d'erreurs serveur (5xx) vers un webhook (`ALERT_WEBHOOK_URL`) sans donnée personnelle, limitées en fréquence (`apps/api/src/common/error-alerts.ts`) ; export des données de l'utilisateur journalisé. **Reste** : un outil de suivi d'erreurs complet (pile d'appels, regroupement) si le volume le justifie. |
| **A10 SSRF** | Conforme au code | Le relais de la PWA n'appelle que des chemins de l'API contrôlés ; la console n'ouvre un fichier distant que si l'adresse est validée (`isSafeFileUrl`), sans suivre de redirection. |

**Non couvert par cet audit** : test d'intrusion réel, analyse de l'infrastructure (pare-feu, sauvegardes, accès SSH), application mobile sur appareil, déni de service à grande échelle, ingénierie sociale.
