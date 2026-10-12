# 3. Protection des données personnelles

Cadre : Livre V du Code du numérique (loi n° 2017-20, modifiée par la loi n° 2020-35), contrôlé par l'APDP. Principes : finalité, pertinence, durée limitée, sécurité, droits des personnes. Le régime exact des formalités (déclaration ou autorisation, selon les traitements, notamment pour les données de localisation et les pièces d'identité) et les montants de sanctions cités par certains sites sont **[À VÉRIFIER auprès de l'APDP et du texte officiel]** : je n'ai pas pu les confirmer.

## Registre des traitements (état réel du produit)
| Traitement | Données | Finalité | Base | Accès | Durée proposée |
|---|---|---|---|---|---|
| Compte et connexion | Téléphone, prénom, photo, ville, préférences, jetons de session, appareils | Identifier la personne, sécuriser l'accès | Contrat | L'utilisateur, support | Durée du compte ; suppression à la demande |
| Codes de connexion (OTP) | Téléphone, empreinte du code | Vérifier le numéro | Contrat | Système seulement | **24 h** après expiration |
| Sessions | Appareil, dates | Maintenir la connexion | Contrat | Système | **30 jours** après expiration ou révocation |
| Profil conducteur | Pièces d'identité, permis, carte grise, dates d'expiration, véhicule | Vérifier le conducteur | Contrat + intérêt légitime (sécurité) | Vérificateurs et super-admin, **accès journalisé** | Durée de la qualité de conducteur ; **suppression à la fermeture du compte** ; pièces refusées : 90 jours |
| Trajets et réservations | Itinéraire, horaires, places, statut | Mise en relation, historique | Contrat | Participants ; admin | **5 ans** sous forme réduite **[À VÉRIFIER : durée légale]** |
| Position en direct pendant un trajet | Dernière position | Suivi partagé avec un proche | Consentement | Le proche muni du lien | **24 h** |
| Liens de partage | Empreinte du jeton, dates | Partage de trajet | Consentement | Le proche | **7 jours** après expiration |
| Messagerie | Messages courts | Coordination du trajet | Contrat | Les 2 participants ; modération sur signalement | **12 mois** après le trajet |
| Évaluations | Notes, commentaires | Confiance | Intérêt légitime | Public (note), modération | Durée du compte |
| Signalements et blocages | Motif, parties | Sécurité | Intérêt légitime | Modération | **24 mois** après clôture |
| Alertes d'urgence | Position (facultative), note, traitement | Sécurité des personnes | Intérêt vital / légitime | Équipe d'astreinte | **12 mois** après traitement |
| Recherches | Utilisateur, nombre de résultats | Statistiques de matching | Intérêt légitime | Admin (agrégé) | **90 jours** |
| Notifications | Contenu, statut | Informer | Contrat | Système | **90 jours** |
| Journal d'audit admin | Acteur, action, cible | Traçabilité | Intérêt légitime / obligation de sécurité | Super-admin | **24 mois** |
| Acceptation des textes juridiques | Document, version, date | Preuve de consentement | Contrat, intérêt légitime | Durée du compte ; conservée avec le compte anonymisé, sans donnée d'identité |
| Détection d'abus | Indicateurs par utilisateur | Lutte contre le détournement | Intérêt légitime | Modération | Durée du dossier, puis 24 mois |

Les durées sont des **propositions** à valider avec l'avocat et l'APDP. Elles sont appliquées par une tâche automatique quotidienne de l'API (`RetentionService`).

## Mesures de protection en place
- Codes de connexion et jetons stockés sous forme hachée ; jamais en clair dans les journaux.
- Documents de conducteurs en stockage privé, liens signés de courte durée, accès réservé aux rôles autorisés et journalisé.
- Localisation approximative (3 décimales) pour les non-participants ; adresse du domicile non exposée.
- Numéro de téléphone non partagé entre utilisateurs dans le chat.
- Exports CSV protégés contre l'injection de formules ; rôles d'administration à privilèges minimaux ; reconnexion obligatoire des administrateurs après 12 h.
- Suppression de compte en libre-service : données personnelles effacées, historique conservé de façon anonyme pour les autres participants.

## Droits des personnes et procédure
| Droit | Comment l'exercer | Délai interne proposé |
|---|---|---|
| Information | Politique de confidentialité (doc 4) à l'inscription | — |
| Accès / portabilité | Demande au support ; export manuel par un super-admin | 30 jours |
| Rectification | Modification du profil dans l'application | immédiat |
| Suppression | Bouton « Supprimer mon compte » | immédiat |
| Opposition | Demande au support | 30 jours |

Désigner un **référent protection des données** (un associé suffit au démarrage) et publier une adresse de contact dédiée.

## Incident de sécurité (procédure)
1. Détecter (alertes, signalement) puis **contenir** : révoquer les sessions concernées, couper l'accès compromis, changer les secrets.
2. Évaluer : quelles données, combien de personnes, risque pour elles.
3. Notifier l'APDP et les personnes concernées si le risque est élevé, dans le délai prévu par la loi **[À VÉRIFIER]**.
4. Documenter dans un registre des incidents ; retour d'expérience sous 14 jours.

## Formalités avant l'ouverture au public
- [ ] Prendre rendez-vous avec l'APDP, présenter le registre ci-dessus et déterminer le régime applicable.
- [ ] Déposer déclaration(s) ou demande(s) d'autorisation.
- [ ] Vérifier l'obligation de désigner un délégué et les règles de transfert de données hors du Bénin (hébergement, SMS, cartographie, notifications, tous situés à l'étranger).
- [ ] Faire figurer le numéro de récépissé dans la politique de confidentialité.
- [ ] Contrats de sous-traitance (hébergeur, SMS, cartographie) avec clauses de protection des données.

## Sources consultées
[Code du numérique, résumé](https://www.consentstack.io/regulations/bj-code-numerique) (site commercial, non officiel), [CIO Mag, exercice des droits](https://cio-mag.com/?p=53364), [décret 2020-187](https://sgg.gouv.bj/doc/decret-2020-187/download). Texte officiel à consulter sur sgg.gouv.bj et apdp.bj.
