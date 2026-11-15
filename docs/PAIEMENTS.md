# Paiements, commission, séquestre et reversements

Ce document décrit l'implémentation côté API (`apps/api/src/payments`) des spécifications 1, 5, 9, 12 et 14 de `FEATURES.md`.
Le volet juridique et financier (agrément, fiscalité, textes) relève de professionnels : rien ici ne vaut avis juridique.

## 1. Principes

- **Prix libre** : le conducteur fixe le prix par passager, entier de FCFA supérieur ou égal à 0. Aucun minimum, aucun maximum. `suggestFare` n'est qu'une aide facultative. Un trajet à 0 FCFA est autorisé : aucune étape de paiement.
- **Montants en FCFA entiers**, calculés par `money.ts` (`computeAmounts`) et **figés** dans le paiement au moment du débit (une modification ultérieure de la commission ne touche pas un paiement existant).
- **Commission** : pourcentage (0 à 50 %) ou montant fixe par réservation, à la charge du conducteur (défaut) ou du passager. Paramètre `commission`, modifiable par la finance. Invariant : `payé = net conducteur + commission` (DRIVER) ou `payé = prix + commission` (PASSENGER).
- **Séquestre** : le paiement est collecté à la réservation et reste en séquestre (`HELD`) jusqu'à la fin du trajet.
- **Doubles paiements impossibles** : clé d'idempotence obligatoire (`Idempotency-Key`), `Payment.idempotencyKey` unique, `IdempotencyRecord`, et un index unique partiel : un seul paiement actif (`PENDING`, `HELD`, `RELEASED`, `DISPUTED`) par réservation, même avec une clé différente.

## 2. Flux

1. `GET /bookings/quote?tripId&seats` (ou le bloc `pricing` du détail du trajet) : prix, commission, total, politique d'annulation.
2. `POST /bookings` : si prix total > 0 et paiement activé, la réservation naît en `AWAITING_PAYMENT` (expire après 15 min sans rien prélever, le conducteur n'est PAS notifié). Sinon elle part directement au conducteur (`PENDING`).
3. `POST /payments/process` `{bookingId, method, phone}` avec `Idempotency-Key` : `Payment` `PENDING` -> appel fournisseur -> `HELD` (écriture `PAYMENT`) et réservation `PENDING`, notification du conducteur, acceptation automatique si activée. Échec : `FAILED` + notification, nouvelle tentative avec une NOUVELLE clé.
4. Le conducteur accepte ou refuse (refus, expiration, annulation du trajet : remboursement intégral).
5. Fin de trajet (`complete`) : `HELD` -> `RELEASED`, écriture `COMMISSION`, reversement `PENDING` programmé à `maintenant + payouts.delayHours` (24 h par défaut).
6. Tâche planifiée : exécute les reversements échus via le fournisseur (jamais plus que le collecté, jamais deux fois, reversements `FROZEN` ignorés), écriture `PAYOUT`.

États d'un paiement : `PENDING`, `HELD`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED`, `RELEASED`, `DISPUTED` (transitions : `canPaymentTransition`).

### Annulations et remboursements

| Cas | Remboursement |
|---|---|
| Refus du conducteur, expiration, trajet jamais démarré, annulation du trajet par le conducteur | Intégral |
| Annulation par le passager d'une demande pas encore acceptée | Intégral |
| Annulation par le passager d'une réservation acceptée | Barème (`cancellation`) selon les heures restantes (défaut : gratuit à plus de 24 h, 10 % entre 2 h et 24 h, 50 % à moins de 2 h) |
| Annulation par le conducteur d'une réservation acceptée | Intégral |
| Manuel (finance) | Total ou partiel, tant que les fonds sont en séquestre ou en litige |

La pénalité est répartie par `splitPenalty` : reversement au conducteur (`PENALTY`, `COMMISSION`, `Payout`). Le remboursement est mis en file (`Refund PENDING`) dans la même transaction que l'annulation (une seule annulation est appliquée si deux acteurs annulent en même temps), puis versé par une tâche avec reprise sur échec (`PENDING`, `FAILED`, `DONE`, 6 tentatives, délai croissant).

Un passager absent (signalé `NO_SHOW`) a payé sa place : ses fonds sont libérés au conducteur comme les autres.

### Litiges

`POST /disputes/:paymentId/freeze-payout` : `HELD` -> `DISPUTED` (la fin de trajet ne libère pas les fonds) ou reversement `PENDING` -> `FROZEN`. `POST /disputes/:paymentId/release` : un paiement `DISPUTED` est libéré si le trajet est terminé, sinon remis en séquestre ; un reversement `FROZEN` redevient `PENDING`.

## 3. Endpoints

| Route | Accès |
|---|---|
| `GET /commissions/config`, `GET /cancellation-policy` | Public |
| `GET /bookings/quote` | Connecté |
| `POST /payments/process` (`Idempotency-Key` obligatoire) | Passager |
| `GET /payments/:id`, `GET /receipts/:paymentId` | Payeur, conducteur concerné, administrateur (FINANCE, SUPPORT, SUPER_ADMIN) |
| `GET /payouts` | Conducteur (à venir, gelés, perçus) |
| `GET /transactions/history`, `GET /transactions/export?format=csv` | Utilisateur (filtres `from`, `to`, `type`, `status`, `take` <= 100, `skip`) |
| `PUT /admin/settings/commission`, `PUT /admin/settings/cancellation`, `POST /payouts/schedule` | FINANCE ou SUPER_ADMIN, audités (`FINANCE_SETTING_CHANGED`) |
| `POST /payments/:id/refund`, `POST /disputes/:paymentId/freeze-payout`, `POST /disputes/:paymentId/release` | FINANCE ou SUPER_ADMIN, audités |
| `GET /transactions/audit` (grand livre + journal d'audit financier), `GET /admin/finance/summary` | FINANCE ou SUPER_ADMIN |

Paramètres (table `Setting`) : `commission`, `cancellation`, `payouts.delayHours` (24), `payments.enabled` (true).

## 4. Fournisseur de paiement

Interface `PaymentProvider` (`charge`, `refund`, `payout`), chaque opération idempotente sur une clé fournie par l'appelant. Variable d'environnement `PAYMENT_PROVIDER` :

- `stub` (défaut hors production) : simulation déterministe, un numéro finissant par `0000` est refusé. **Refus de démarrer en production.**
- `fedapay` : connecteur FedaPay (MTN et Moov au Bénin), voir § 4 bis.
- `mtn`, `moov`, `orange` : **non implémentés**. Les choisir fait échouer le démarrage de l'API (message explicite) plutôt que de simuler des paiements.

### 4 bis. FedaPay

Choisi comme prestataire (`PAYMENT_PROVIDER=fedapay`). Code : `apps/api/src/payments/fedapay/`. Contrat relevé dans docs.fedapay.com et dans le code du SDK officiel `fedapay` (Node.js).

**Configuration** : `FEDAPAY_SECRET_KEY` (clé secrète du compte), `FEDAPAY_ENV` (`sandbox` ou `live`), `FEDAPAY_WEBHOOK_SECRET` (secret `wh_…` du point de terminaison, différent entre test et réel). Le sandbox est refusé en production (sauf `ALLOW_SIMULATED_PAYMENTS=true` en préproduction).

**Paiement** (« sans redirection ») : création de la transaction (`POST /transactions`) → jeton (`POST /transactions/{id}/token`) → demande de confirmation sur le téléphone du client (`POST /mtn_open` ou `/moov`) → relecture du statut. Le client confirme avec son code Mobile Money : le résultat n'est **pas immédiat**.
- Décision rapide (≈ 10 s) : fonds en séquestre (`approved`, `transferred`) ou échec (`declined`, `canceled`).
- Sinon : la réponse de `POST /payments/process` est `status: "PENDING"` (le paiement reste `PENDING` avec sa référence FedaPay). **Ce n'est ni un échec ni un succès** : l'application attend, puis le paiement est réglé par le **webhook** (rapide) ou par le **rapprochement** chaque minute (filet). Un paiement en attente n'est jamais déclaré échoué par simple écoulement du temps tant que FedaPay le connaît.
- Rejouer la même `Idempotency-Key` pendant l'attente répond tout de suite « en attente » ; après règlement, elle rend le résultat final.
- Confirmation tardive d'un client dont la réservation a expiré ou été annulée entre-temps : fonds remboursés automatiquement (pas de réservation fantôme).

**Webhook** : déclarer dans le tableau de bord FedaPay (Webhooks) l'URL `https://<API_DOMAIN>/api/v1/payments/webhooks/fedapay`, événements `transaction.*`. La signature (`X-FEDAPAY-SIGNATURE`, HMAC-SHA256 de `<horodatage>.<corps brut>`, tolérance 5 min) est vérifiée avant tout ; le contenu ne sert qu'à savoir quelle transaction relire (le statut est toujours relu chez FedaPay). Réponses : 200 (authentique, même inconnu), 400 (signature invalide), 500 (échec de traitement, FedaPay réessaie : le traitement est idempotent).

**Idempotence** : FedaPay n'a pas d'en-tête d'idempotence. Chaque objet créé (transaction, dépôt) est mémorisé sous la clé d'idempotence (table `ProviderOperation`) ; un rejeu **reprend** l'objet existant. Limite : si le processus s'arrête entre la réponse de FedaPay et l'enregistrement de la clé, un rejeu crée un second objet (la clé figure dans `custom_metadata` / `merchant_reference` pour le retrouver au rapprochement).

**Remboursements et reversements** : par « dépôts » FedaPay (`POST /payouts` puis `PUT /payouts/start`) vers le client de la transaction d'origine (remboursement) ou le numéro du conducteur (reversement, opérateur détecté par FedaPay). La documentation ne décrit pas d'API de remboursement (le bouton du tableau de bord est limité à MTN). Un dépôt non terminé est repris avec la même clé (jamais deux dépôts).

**Limites connues**
- **Orange Money** n'est pas proposé par FedaPay au Bénin : un paiement Orange est refusé (« Ce moyen de paiement n'est pas disponible »). Celtiis (`sbin`) existe chez FedaPay mais n'est pas dans l'application.
- **Frais FedaPay** non modélisés : ils réduisent le solde réel ; la commission de l'application doit les couvrir (décision financière) et le rapprochement comptable doit les isoler.
- Numéros béninois : la documentation FedaPay donne des exemples à 8 chiffres (« +22997… ») ; le passage à 10 chiffres (« 01… ») est à valider en sandbox.
- **Rien n'a été envoyé à FedaPay** à l'écriture : validation en sandbox obligatoire avant toute mise en service (voir la liste ci-dessous).

**À valider en sandbox (compte de test, clés de test)** : (1) paiement MTN et Moov approuvé / refusé / abandonné ; (2) forme réelle des réponses (`v1/transaction`, `v1/payouts`) et des statuts ; (3) webhook réel et signature ; (4) remboursement par dépôt vers le client de la transaction (le champ `customer: {id}` est-il accepté par `POST /payouts` ?) ; (5) reversement vers un conducteur sans `mode` ; (6) numéros à 8 et 10 chiffres ; (7) frais prélevés.

### Ce qui manque avant la mise en production

1. **Contrats et agrément** : contrat marchand (collecte et décaissement) avec MTN MoMo, Moov Money et Orange Money (ou un agrégateur agréé), statut juridique de l'opération de séquestre et de reversement (établissement de paiement, banque partenaire, compte de cantonnement), à faire valider par un avocat et un expert-comptable.
2. **Clés et identifiants** : clés d'API, secrets, identifiants marchand par opérateur, dans un gestionnaire de secrets (jamais dans le dépôt), rotation, comptes de recette.
3. **Connecteurs** : une classe par opérateur qui étend `PaymentProvider`, branchée dans `provider.factory.ts`.
4. **Rapprochement quotidien** entre le grand livre et les relevés du prestataire (les paiements en attente sont déjà rapprochés chaque minute avec FedaPay : webhook et `reconcilePending`).
5. **Remboursement d'un débit réussi mais non enregistré** (cas limite : débit effectué puis paiement déjà déclaré périmé) : journalisé en erreur, à rapprocher manuellement.
6. **Montant des frais opérateurs**, taxes (TVA sur la commission), reçu fiscal conforme, déclaration des transactions (impôts, APDP).
7. **Reversement** : aujourd'hui vers le numéro de téléphone du compte du conducteur. Prévoir un numéro de reversement dédié et vérifié.
8. **Cartes bancaires** : hors périmètre (conformité PCI-DSS à traiter avec un prestataire certifié).
9. **Ajustement du paiement en cas de changement du nombre de places** d'une réservation déjà payée : refusé tant qu'aucun gestionnaire n'est branché (`booking-changes.service.ts`). Le remplacement automatique de trajet (spécification 10) n'est pas traité ici.

## 5. Conservation et audit (7 ans)

- Les paiements, remboursements, reversements, écritures du grand livre (`LedgerEntry`) et le journal d'audit (`AuditLog`) sont conservés **au moins 7 ans** (obligation fiscale). La purge nocturne de conservation (`privacy/retention`) **ne les touche pas** (testé : `test/payments-refunds.integration.spec.ts`). La règle de purge du journal d'audit à 24 mois a été retirée.
- `LedgerEntry` et `AuditLog` sont **en écriture seule** (déclencheur `forbid_mutation` : UPDATE et DELETE refusés par la base).
- Le grand livre est consultable par la finance (`GET /transactions/audit`) ; chaque consultation est elle-même journalisée (`FINANCE_AUDIT_VIEWED`).
- Les numéros de téléphone de paiement ne sont jamais stockés en clair (`payerPhoneMasked` : 4 derniers chiffres).
- Une demande de suppression de compte ne doit pas effacer les données financières : elles sont à anonymiser (pas à supprimer) après le délai légal. Cette anonymisation n'est pas encore automatisée.
- Le dossier `docs/gestion/03-protection-des-donnees.md` indique 24 mois pour le journal d'audit : à mettre à jour (7 ans pour les écritures financières) après validation par l'avocat.

## 6. Tâches planifiées

| Tâche | Fréquence | Rôle |
|---|---|---|
| `BookingJobs.expireAwaitingPayment` | 1 min | Expire les réservations sans paiement après 15 min |
| `BookingJobs.expirePending` | 1 min | Expire les demandes sans réponse et rembourse |
| `SettlementService.processRefunds` | 30 s | Verse les remboursements, reprend les échecs |
| `SettlementService.processPayouts` | 1 min | Exécute les reversements échus |
| `SettlementService.failStalePayments` (→ `PaymentsService.reconcilePending`) | 1 min | Rapproche les paiements en attente avec le fournisseur : confirmés → séquestre, refusés → échec, jamais reçus et périmés → échec |

Toutes sont sûres à plusieurs instances (verrou de ligne `FOR UPDATE SKIP LOCKED`, gardes d'état, clés d'idempotence côté fournisseur) et désactivables avec `JOBS_ENABLED=false`.
