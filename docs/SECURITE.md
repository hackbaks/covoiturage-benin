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

## Durcissement des comptes, pièces et données personnelles (lot sécurité)

### Conservation des données lors de la suppression d'un compte
- Supprimés dans la même transaction : sessions (révoquées), jetons d'appareil, notifications, recherches enregistrées, compte de reversement (numéro Mobile Money), pièces du conducteur, dossiers d'identité, photos de véhicule.
- Dépersonnalisés : plaques (remplacées par un jeton aléatoire), marque, modèle et couleur des véhicules ; commentaires d'évaluations rédigés par la personne ; motifs de contestation reçus ; profil (nom, téléphone, photo).
- Les fichiers du stockage sont supprimés après la base ; un échec laisse au pire un objet orphelin, expiré par la règle de cycle de vie ci-dessous.
- Conservés : trajets et réservations passés (identité anonyme), pour les autres participants ; journal d'audit ; écritures comptables.
- Messages échangés dans une réservation : conservés 365 jours après leur envoi puis purgés (`RETENTION_DAYS.message`), y compris après la suppression du compte de l'un des participants, parce qu'ils appartiennent aussi à l'autre participant. Durée à valider avec l'avocat et l'APDP.
- La suppression exige une connexion par code de moins de 10 minutes (erreur `REAUTH_REQUIRED` sinon) et refuse s'il reste un trajet ou une réservation à venir (contrôlé dans la transaction).

### Fichiers déposés
- À l'enregistrement d'un fichier (identité, pièces du conducteur, photos de véhicule et de profil), l'API relit les 12 premiers octets et vérifie la signature réelle (JPEG `FFD8FF`, PNG `89504E47`, PDF `%PDF-`), qui doit correspondre au type annoncé. Les clés de stockage doivent avoir la forme exacte `<espace>/<utilisateur>[/<véhicule>]/<uuid>.(jpg|png|pdf)`.
- Les liens de lecture imposent `ResponseContentType` (déduit de l'extension) et `Content-Disposition: attachment`.
- **Règle de cycle de vie du bucket (à configurer chez l'hébergeur)** : les objets déposés mais jamais rattachés à une ligne en base sont expirés sous 24 heures (règle d'expiration sur les préfixes `identity/`, `drivers/`, `vehicles/`, `users/`, avec étiquette ou fenêtre de 24 h ; le rattachement est garanti par la base, pas par le stockage). À vérifier à chaque changement d'hébergeur.

### Administration
- Aucun administrateur ne décide de son propre dossier (identité, conducteur, véhicule) : réponse 403.
- Les pièces d'un conducteur ne sont plus incluses dans le détail : lien à la demande (`GET admin/drivers/:id/documents/:docId/url`, rôle VERIFICATION, 60 s, audit avant remise).
- Numéros de téléphone masqués pour le personnel partout (listes, files d'attente, rôles, export CSV) ; le numéro complet ne s'obtient que par `reveal-phone` avec motif. Recherche par numéro : égalité exacte sur le numéro complet, support seulement, journalisée.
- Export CSV des utilisateurs : un par heure et par administrateur, nombre de lignes journalisé.
- Connexion : un code par minute et par numéro, plafonds par adresse IP et global quotidien (`OTP_MIN_INTERVAL_SECONDS`, `OTP_MAX_REQUESTS_PER_IP_PER_HOUR`, `OTP_MAX_REQUESTS_PER_DAY`) ; essais de code réservés atomiquement ; rejeu d'un jeton de rafraîchissement déjà utilisé : toute la famille de sessions est révoquée.
