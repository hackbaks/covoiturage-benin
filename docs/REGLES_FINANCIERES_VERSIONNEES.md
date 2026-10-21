# Règles financières versionnées

Étape 2 de la mise en conformité avec le cahier des charges (RM-008 : « les règles commerciales sont versionnées et ne changent pas rétroactivement les réservations existantes » ; REC-025). Code : `apps/api/src/settings/settings.service.ts`, migration `0014`.
Le volet juridique et financier relève de professionnels : rien ici ne vaut avis juridique.

## 1. Principe

La **commission** et le **barème d'annulation** ne sont plus des réglages que l'on écrase. Chaque modification ajoute une **version** (par pays) ; une version publiée ne change plus jamais.

- Tables `CommissionPolicyVersion` et `CancellationPolicyVersion` : pays, numéro, règles, date d'entrée en vigueur, auteur, motif. **Écriture seule** (déclencheur de base : UPDATE et DELETE refusés), comme le grand livre.
- Version en vigueur = la plus récente dont la date d'effet est passée.
- Une **réservation fige** les deux versions en vigueur à sa création (`Booking.commissionVersionId`, `cancellationVersionId`). C'est ce que le passager voit dans le devis et accepte.

## 2. Ce qui utilise la version figée

| Opération | Règle appliquée |
|---|---|
| Paiement | Commission figée de la réservation |
| Modification du nombre de places (complément ou remboursement) | Commission figée |
| Annulation par le passager | Barème figé (pénalité) et commission figée (partage de la pénalité) |
| Remboursement manuel partiel (finance) | Commission figée de la réservation du paiement |
| Transfert vers un trajet de remplacement | Règles figées de l'**ancienne** réservation, reprises par la nouvelle : le passager n'a pas accepté de nouvelles conditions |
| Nouvelle demande après annulation ou expiration | Règles en vigueur à ce moment |

Les montants d'un paiement déjà débité restent figés dans `Payment`, comme avant.

`GET /reservations/:id` ajoute (étape 8) :

- `commissionVersion` : numéro de la commission **figée** de la réservation ;
- `cancellationPolicy: { version, tiers: [{ minHours, maxHours, refundPercent }], hoursBeforeDeparture, refundIfCancelledNowXof }`, lue sur la version **figée** (`cancellationVersionId`), jamais sur celle en vigueur. `tiers` va du palier le plus long (`maxHours: null`) au plus court ; `refundPercent` = 100 − pénalité. `hoursBeforeDeparture` est la mesure du barème (négative si le départ est passé). `refundIfCancelledNowXof` est ce que rembourserait l'annulation **maintenant** ; `null` s'il n'y a pas de paiement retenu en séquestre, si l'annulation n'est plus possible (réservation terminée, trajet démarré) ou si la personne qui consulte est le conducteur.
- Une réservation d'avant le versionnement (sans version figée) retrouve la version en vigueur à sa création (numéro 0 s'il n'en existait aucune).

**Une seule règle de calcul** : l'annulation réelle (`BookingsService.cancel`) et l'aperçu appellent les mêmes fonctions : `cancellationTermsFor` (qui subit le barème : le passager qui annule une réservation **acceptée**, tout autre cas est remboursé intégralement), `hoursBeforeDeparture`, `refundAmountOnCancel` / `refundOnPassengerCancel` (`payments/money.ts`) et `findEscrowPayment` / `cancellationRefundXof` (`payments/settlement-ops.ts`). Un test compare l'aperçu au remboursement réellement mis en file à plusieurs distances du départ.

Le devis (`GET /bookings/quote`) et le détail d'un trajet affichent les règles **en vigueur** ; le devis indique aussi `commissionVersion` et `cancellationVersion`.

## 3. Publier une version

`PUT /admin/settings/commission` et `PUT /admin/settings/cancellation` (FINANCE ou SUPER_ADMIN) créent une **nouvelle version**. Champs facultatifs :

| Champ | Effet |
|---|---|
| `countryId` | Pays concerné ; le Bénin par défaut |
| `reason` | Motif de 5 à 300 caractères, conservé avec la version et dans l'audit |
| `effectiveFrom` | Entrée en vigueur : maintenant par défaut, **au plus un an plus tard** ; jamais dans le passé, jamais avant une version déjà programmée |

La réponse contient `version` et `effectiveFrom`. L'audit `FINANCE_SETTING_CHANGED` consigne pays, version, date d'effet, motif, avant et après.

Lecture : `GET /commissions/config` et `GET /cancellation-policy` (publics, `?countryId=`) renvoient la version en vigueur. L'historique complet est dans `GET /admin/settings/commission/versions` et `…/cancellation/versions` (FINANCE).

## 4. Migration et pays

- La migration `0014` crée la **version 1** de chaque pays à partir des réglages existants (table `Setting`), ou des valeurs par défaut du code (10 % à la charge du conducteur ; gratuit à plus de 24 h, 10 % entre 2 h et 24 h, 50 % à moins de 2 h). Elle prend effet « depuis toujours » : toute réservation passée y est rattachée. Les anciennes lignes `commission` et `cancellation` de `Setting` sont retirées.
- Une réservation sans version figée (cas défensif) retrouve la version qui était en vigueur à sa création, jamais celle du jour.
- Un nouveau pays naît avec une version 1 **copiée du pays par défaut** ; elle est à ajuster avant d'ouvrir le pays.

## 5. À savoir

- Le délai de reversement (`payouts.delayHours`) reste un réglage simple, non versionné.
- Le barème d'annulation est lié à la réservation, mais **aucun texte contractuel** n'est encore associé à une version : les conditions générales doivent le citer (volet juridique).
- Le back-office n'envoie pas encore de motif ni de date d'effet (étape 8) : ces champs sont facultatifs pour ne pas casser l'écran actuel.
- Les offres de remplacement affichent leurs montants avec la commission du pays par défaut ; le transfert, lui, applique les règles figées.

## 6. Lecture des versions figées et date d'effet
- `GET /payments/:id` renvoie `commissionVersion`, `cancellationVersion` (numéros figés par la réservation, jamais ceux en vigueur) et `bookingModeSnapshot`.
- `GET /commissions/config` et `GET /cancellation-policy` ajoutent `effectiveFrom` (ISO) : date d'effet de la version en vigueur.
