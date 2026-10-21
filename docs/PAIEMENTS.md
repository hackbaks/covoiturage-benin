# Paiements, commission, séquestre et reversements

Ce document décrit l'implémentation côté API (`apps/api/src/payments`) des spécifications 1, 5, 9, 12 et 14 de `FEATURES.md`.
Le volet juridique et financier (agrément, fiscalité, textes) relève de professionnels : rien ici ne vaut avis juridique.

## 1. Principes

- **Prix libre** : le conducteur fixe le prix par passager, entier de FCFA supérieur ou égal à 0. Aucun minimum, aucun maximum. `suggestFare` n'est qu'une aide facultative. Un trajet à 0 FCFA est autorisé : aucune étape de paiement.
- **Montants en FCFA entiers**, calculés par `money.ts` (`computeAmounts`) et **figés** dans le paiement au moment du débit (une modification ultérieure de la commission ne touche pas un paiement existant).
- **Commission** : pourcentage (0 à 50 %) ou montant fixe par réservation, à la charge du conducteur (défaut) ou du passager. Paramètre `commission`, modifiable par la finance : chaque modification crée une **version** que les nouvelles réservations figent (voir `REGLES_FINANCIERES_VERSIONNEES.md`). Invariant : `payé = net conducteur + commission` (DRIVER) ou `payé = prix + commission` (PASSENGER).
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

Le montant que rembourserait l'annulation d'une réservation « maintenant » est exposé par `GET /reservations/:id` (`cancellationPolicy.refundIfCancelledNowXof`) ; il est calculé par les fonctions mêmes de l'annulation (voir `REGLES_FINANCIERES_VERSIONNEES.md`). Les remboursements dus à l'annulation d'un trajet (`TRIP_CANCELLED_BY_DRIVER`, `REPLACEMENT_REFUND_*`) alimentent `refundedPassengers` / `refundedXof` des trajets annulés (`GET /trips`, `GET /trips/history`).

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

Paramètres : `commission` et `cancellation` (versionnés par pays, tables `CommissionPolicyVersion` et `CancellationPolicyVersion`), puis `payouts.delayHours` (24) et `payments.enabled` (true) dans la table `Setting`.

## 4. Fournisseur de paiement

Interface `PaymentProvider` (`charge`, `refund`, `payout`), chaque opération idempotente sur une clé fournie par l'appelant. Variable d'environnement `PAYMENT_PROVIDER` :

- `stub` (défaut hors production) : simulation déterministe, un numéro finissant par `0000` est refusé. **Refus de démarrer en production.**
- `mtn`, `moov`, `orange` : **non implémentés**. Les choisir fait échouer le démarrage de l'API (message explicite) plutôt que de simuler des paiements.

### Ce qui manque avant la mise en production

1. **Contrats et agrément** : contrat marchand (collecte et décaissement) avec MTN MoMo, Moov Money et Orange Money (ou un agrégateur agréé), statut juridique de l'opération de séquestre et de reversement (établissement de paiement, banque partenaire, compte de cantonnement), à faire valider par un avocat et un expert-comptable.
2. **Clés et identifiants** : clés d'API, secrets, identifiants marchand par opérateur, dans un gestionnaire de secrets (jamais dans le dépôt), rotation, comptes de recette.
3. **Connecteurs** : une classe par opérateur qui étend `PaymentProvider`, branchée dans `provider.factory.ts`.
4. **Notifications de statut (webhooks)** et **rapprochement** : un paiement dont l'appel a été interrompu reste `PENDING` puis passe à `FAILED` après 10 min (`failStalePayments`). Avec un vrai fournisseur, il faut interroger le statut de la transaction avant ce passage, sinon un client débité pourrait rester sans réservation. Il faut aussi un rapprochement quotidien entre le grand livre et les relevés des opérateurs.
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
| `SettlementService.failStalePayments` | 5 min | Débloque les paiements restés en cours |

Toutes sont sûres à plusieurs instances (verrou de ligne `FOR UPDATE SKIP LOCKED`, gardes d'état, clés d'idempotence côté fournisseur) et désactivables avec `JOBS_ENABLED=false`.
