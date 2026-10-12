# 2. Qualification du covoiturage et règles de transport

## L'enjeu
Le cahier des charges fait reposer le produit sur le **partage de frais d'un trajet que le conducteur effectuait de toute façon**, et non sur un service de transport rémunéré (taxi/VTC). Si la loi béninoise voit dans la plateforme ou les conducteurs une activité de transport public de personnes, des autorisations, des licences et des assurances spécifiques pourraient s'imposer. **Je n'ai trouvé aucun texte béninois qui traite expressément du covoiturage entre particuliers.** Les sources consultées parlent de l'ANaTT (régulation du transport terrestre) et interdisent le transport « mixte » (personnes et marchandises), sans trancher notre cas **[À VÉRIFIER]**.

## Questions à poser (à un avocat béninois spécialisé et à l'ANaTT)
1. Un particulier qui partage un trajet prévu et reçoit une participation aux frais exerce-t-il une activité de transport public soumise à autorisation ?
2. Existe-t-il un seuil ou un plafond de participation qui garde l'opération hors du transport rémunéré (par exemple limité au carburant, péages et amortissement) ?
3. La plateforme, qui met en relation sans transporter, doit-elle être déclarée ou agréée (intermédiaire de transport, service numérique) ?
4. Quelles obligations pèsent sur le véhicule (contrôle technique, carte grise, assurance) et sur le conducteur (permis, ancienneté) ?
5. Le trajet occasionnel entre villes (et non seulement urbain) change-t-il l'analyse ?
6. Quelle responsabilité pour la plateforme en cas d'accident ? Une clause d'exclusion dans les conditions d'utilisation est-elle opposable ?
7. Un paiement via Mobile Money et une commission de la plateforme sont-ils compatibles avec le partage de frais ? (dépend aussi de la réglementation des paiements : BCEAO, doc 6)

## Garde-fous déjà intégrés au produit
Ils permettent de défendre le positionnement mais **ne tiennent lieu ni d'avis juridique ni de preuve de conformité**.

| Règle métier | Où dans le produit |
|---|---|
| Le conducteur déclare que le trajet est préexistant | Champ obligatoire à la publication |
| Participation recommandée calculée par la plateforme, avec plafond et plancher | Réglage « fare » du back-office |
| Limite du nombre de trajets publiés par 24 h | Réglage `limits.tripsPer24h` (6 par défaut) |
| Détection des volumes ou comportements incompatibles avec le partage de frais | Détection d'abus nocturne (aucune sanction automatique : décision humaine) |
| Vérification des documents du conducteur (identité, permis, véhicule) avec suivi des dates d'expiration | Module conducteurs et alertes |
| Suspension possible par la modération | Back-office |

Les valeurs par défaut (barème de participation, seuils anti-abus, limite de 6 trajets/24 h) sont des **valeurs de départ à fixer après l'avis juridique**.

## Décisions à prendre après l'avis
| Question | Option A | Option B |
|---|---|---|
| Paiement | Hors application pendant le pilote (recommandé) | Mobile Money intégré, une fois le cadre validé |
| Revenu de la plateforme | Aucun pendant le pilote | Frais de service ou abonnement (doc 6), uniquement si compatibles avec la qualification |
| Plafond de participation | Barème au kilomètre | Montant fixe par corridor |

## Livrable attendu de la consultation
Une note écrite de l'avocat confirmant (ou non) le modèle, les plafonds admissibles, les obligations de la plateforme et des conducteurs, et la rédaction des clauses de responsabilité. Elle sert de base aux conditions d'utilisation (doc 4) et à l'assurance (doc 5).

## Sources consultées
[ANaTT, interdiction du transport mixte](https://www.gouv.bj/article/2407/interdiction-transport-mixte-republique-benin-anatt-engage-echanges-avec-acteurs/), [décret 2016-205 (attributions de l'ANaTT)](https://sgg.gouv.bj/doc/decret-2016-205/download), [décret 2017-300](https://sgg.gouv.bj/doc/decret-2017-300/download). Je n'ai pas lu le contenu complet de ces décrets.
