# Plafond de prix (partage de frais)

Étape 3 de la mise en conformité avec le cahier des charges (1.2 : « la contribution financière correspond au partage des frais, dans les limites fixées par la politique de la plateforme et le droit applicable » ; 9.3 : règles de calcul ou de plafonnement à faire valider).
Le volet juridique relève de professionnels : aucune valeur de plafond n'est fournie ici, c'est à l'administration de la fixer après validation.

## 1. État par défaut : prix libre

**Le plafond est inactif tant qu'il n'est pas configuré.** Sans configuration, le conducteur fixe librement un prix entier de FCFA, positif ou nul, comme avant. Rien ne change au déploiement.

## 2. Ce qu'on peut configurer

| Réglage | Portée | Rôle |
|---|---|---|
| `fare.cap` = `{ enabled, perKmXof, marginPct }` | Pays (réglage de pays, ou global) | Interrupteur, prix maximal **par kilomètre** (entier, 1 à 10 000), marge de 0 à 200 % au-dessus (carburant, péages, détours) |
| `Corridor.maxFareXof` | Corridor | Prix maximal **par place** sur cet axe (0 à 1 000 000). Vide = pas de plafond propre au corridor |

Calcul du plafond d'un trajet :

1. `fare.cap.enabled` faux : **aucun plafond** (même si un corridor a une valeur).
2. Sinon, si le corridor du trajet a un plafond : **c'est lui** (plus précis, il prime, dans les deux sens).
3. Sinon, si `perKmXof` est renseigné : `⌊distance en km × perKmXof × (1 + marginPct / 100)⌋`.
4. Sinon : aucun plafond.

Un trajet **gratuit (0 FCFA) passe toujours**. Un corridor à 0 impose donc la gratuité.

## 3. Où il s'applique

| Moment | Contrôle |
|---|---|
| Publication d'un trajet | Oui |
| Modification du prix d'un trajet publié | Oui |
| Brouillon | **Non** à l'enregistrement, **oui à la publication** (un brouillon plus ancien que le plafond est refusé à ce moment) |
| Création d'un trajet récurrent | Oui |
| Occurrences d'un trajet récurrent | Plus aucune nouvelle occurrence si le plafond est devenu plus strict que le prix de la règle |
| Trajets déjà publiés | Jamais touchés quand on active ou resserre le plafond |

Le refus est une erreur HTTP 422 avec `code: "FARE_ABOVE_CAP"` et `capXof` (le plafond applicable), pour que l'application puisse l'afficher.

**Distance** : celle de l'itinéraire, **figée sur le trajet à sa création** (`Trip.distanceM`, `RecurringTrip.distanceM`). Création, modification, publication et occurrences utilisent donc toujours la même base. Pour un trajet d'avant ce champ, on retombe sur la longueur du tracé enregistré, à défaut la ligne directe majorée de 30 %.

## 4. Routes

| Route | Accès |
|---|---|
| `GET /countries/:id/fare-policy` | Public : `{ enabled, perKmXof, marginPct }` |
| `GET /countries/:id/corridors` | Public : chaque corridor ouvert expose `maxFareXof` |
| `PUT /admin/countries/:id/settings/fare.cap` | Super-administrateur, motif obligatoire, audité (`COUNTRY_SETTING_CHANGED`) |
| `PUT /admin/settings/fare.cap` | Super-administrateur : valeur globale |
| `POST /admin/corridors/:id/fare-cap` `{ maxFareXof \| null, reason }` | Super-administrateur, motif obligatoire, audité (`CORRIDOR_FARE_CAP_CHANGED`) |

## 5. Pour l'activer (aide-mémoire)

1. Faire valider la règle de plafonnement par un avocat (document 02 du dossier de gestion).
2. Fixer `fare.cap` du pays : `enabled: true`, `perKmXof`, `marginPct`.
3. Au besoin, poser un `maxFareXof` sur certains corridors.
4. Vérifier avec un trajet d'essai et `GET /countries/:id/fare-policy`.

## 6. Limites connues

- Le plafond est **par place**. Il ne limite ni le nombre de places ni le total encaissé.
- Il ne distingue pas le sens, le type de véhicule ni l'heure : un corridor est orienté, l'aller et le retour ont chacun leur plafond.
- L'application mobile et le back-office n'affichent pas encore le plafond ni le message `FARE_ABOVE_CAP` (étape 8) : l'API les fournit.
- `fare.perKmXof` (prix **suggéré**, réglage `fare`) et `fare.cap.perKmXof` (prix **maximal**) sont deux réglages distincts.
