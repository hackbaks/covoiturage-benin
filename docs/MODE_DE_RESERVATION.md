# Mode de réservation : automatique ou manuel, par trajet

Étape 4 de la mise en conformité avec le cahier des charges (3.6, 5.2.B `trips.booking_mode`, 5.2.C `bookings.booking_mode_snapshot`, filtre « mode de réservation » de la recherche 3.5). Code : `apps/api/src/trips/booking-mode.ts`, migration `0016`.

## 1. Principe

Chaque trajet porte son **mode de réservation** :

| Mode | Effet |
|---|---|
| `AUTOMATIC` | La demande est **acceptée d'office** dès qu'elle est transmise au conducteur, tant qu'il reste des places. Sur un trajet payant, c'est après la mise en séquestre du paiement. Sans place, la demande reste en attente de décision manuelle. |
| `MANUAL` | Le conducteur accepte ou refuse dans le délai prévu (comportement historique). |

## 2. Comment le mode est choisi

- À la création d'un trajet (ou d'une règle récurrente), le champ `bookingMode` est facultatif. S'il est absent, c'est la **préférence du conducteur** (`UserPreference.autoAccept`) qui sert de valeur par défaut. S'il est donné, il prime, dans les deux sens.
- La préférence se lit dans `GET /me` (`autoAccept`, faux tant que la personne n'a rien choisi) et s'écrit par `PATCH /me` (`autoAccept: boolean`) ; la ligne de préférences est créée au besoin.
- Le mode est ensuite **propre au trajet** : modifier la préférence plus tard ne change pas les trajets déjà créés.
- Les occurrences d'un trajet récurrent reprennent le mode de leur règle.
- Le conducteur peut changer le mode d'un trajet à tout moment avant le départ (`PATCH /trips/:id`, `bookingMode`). Le changement vaut pour les **nouvelles demandes**.

## 3. Ce que la réservation retient

La réservation copie le mode du trajet **au moment de la demande** (`Booking.bookingModeSnapshot`) : c'est celui que le passager a vu. Conséquences :

- Une demande en attente de paiement garde son mode même si le conducteur le change avant que le passager ne paie.
- Une demande déjà transmise reste à décider si le trajet passe ensuite en automatique.
- Une réservation issue d'un trajet de remplacement copie le mode du trajet de remplacement.

## 4. Recherche

Chaque résultat de `GET /trips/search` expose `bookingMode`. Le filtre `bookingMode=AUTOMATIC|MANUAL` ne garde que les trajets de ce mode (les recherches sauvegardées et leurs alertes le reprennent). Une valeur inconnue est refusée (HTTP 400).

## 5. Migration

La migration `0016` fait en sorte que **rien ne change au déploiement** : les trajets et règles existants sont automatiques si leur conducteur avait activé l'acceptation automatique, manuels sinon. Les réservations d'avant n'ont pas de copie du mode (champ vide).

## 6. Limites connues

- Les places ne sont pas bloquées avant l'acceptation (décision 4B : voir `ECARTS_CAHIER_DES_CHARGES.md`). En mode automatique, deux passagers peuvent demander la dernière place en même temps : un seul est accepté, l'autre reste en attente et sera remboursé s'il avait payé.
- L'application mobile et le back-office n'ont pas encore de commutateur par trajet ni de filtre (étape 8) : l'API les fournit.
- Il n'y a pas d'acceptation rétroactive des demandes en attente quand un trajet passe en automatique : le conducteur les traite.
