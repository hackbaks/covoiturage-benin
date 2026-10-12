# 9. Audit du volet non informatique

Méthode : relecture de chaque document contre (a) les cahiers de devis et le cahier des charges du dossier `docs/`, (b) le code réel (ce que le produit fait vraiment), (c) un recalcul des chiffres. Classement par gravité. Les points « à valider » ne sont **pas** des anomalies corrigibles par moi : ils exigent un professionnel local.

## A. Anomalies trouvées et corrigées

| # | Gravité | Constat | Correction |
|---|---|---|---|
| 1 | **Haute** | Le doc 3 promettait des durées de conservation « appliquées par une tâche automatique », mais **aucune purge n'existait** dans le code : codes OTP, sessions, positions en direct, messages, notifications et journaux se seraient accumulés indéfiniment (non-conformité aux principes de durée limitée et de minimisation) | Ajout de `RetentionService` (purge quotidienne à 04 h 15, heure du Bénin), durées centralisées dans `privacy/retention.ts`, test unitaire et test d'intégration sur PostGIS (suppression de l'échu, conservation du récent et des notifications en file, idempotence) |
| 2 | **Haute** | Doc 6 : le besoin de financement annoncé (« 8 à 13 M ») mélangeait deux scénarios ; le haut de fourchette réel est de 14,7 M | Tableau recalculé, conclusion corrigée en « 8 à 15 M FCFA » |
| 3 | Moyenne | Le doc 3 prévoyait la suppression des pièces refusées après 90 jours sans mécanisme | Règle `rejectedDocuments` ajoutée à la purge ; le fichier du stockage est supprimé avant la ligne en base |
| 4 | Basse | Les noms de variables d'environnement du doc 8 ont été vérifiés contre `env.ts` | Alignés sur les variables réelles (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `SMS_*`) |

Chiffres recalculés et confirmés : total de départ (10,9 – 13,0 M externalisé ; 2,7 – 4,8 M hors développement), charges mensuelles (490 000 – 1 030 000 FCFA), coût des SMS (≈ 180 FCFA pièce ; 72 000 FCFA/mois à 200 utilisateurs ; ≈ 720 000 à 2 000), seuil de rentabilité (≈ 4 700 réservations/mois à 150 FCFA).

## B. Écarts connus entre les documents et le produit (non corrigés)

| # | Gravité | Écart | Raison / action |
|---|---|---|---|
| 1 | ~~Haute~~ **Résolu** | La **charte du conducteur** devait être acceptée à l'activation du mode conducteur | Acceptation horodatée et versionnée en place (API et application). Reste à faire valider le texte par l'avocat |
| 2 | ~~Haute~~ **Résolu** | Les **CGU et la politique de confidentialité** n'étaient pas affichées dans l'application | Écrans de lecture, case d'acceptation à l'accueil, version enregistrée. Textes encore provisoires |
| 3 | Moyenne | **Aucune assurance** couvrant les passagers | Dépend des assureurs (doc 5) ; règle de lancement posée : pas d'ouverture au public sans réponse écrite |
| 4 | Moyenne | **Historique de trajets conservé 5 ans** sans mécanisme de réduction | Durée légale non vérifiée ; la purge ne touche pas aux trajets. À traiter avec l'avocat |
| 5 | Moyenne | **Exports de données** (droit d'accès) manuels | Acceptable pour le pilote (200 utilisateurs) ; à automatiser si le volume croît |
| 6 | Basse | Suivi d'erreurs (Sentry ou équivalent) non branché | Choix de l'outil à faire |

## C. Points qui ne peuvent pas être vérifiés ici (à valider par des professionnels)

1. **Qualification du covoiturage au Bénin** : aucun texte spécifique trouvé ; risque principal du projet (doc 2).
2. **Formalités APDP** : régime déclaration/autorisation, délai de notification d'incident, transferts à l'étranger (doc 3).
3. **Plafond de participation aux frais** et barème par défaut (50 FCFA/km, min 300, max 5 000) : valeurs de départ.
4. **Régime fiscal** (taux, TVA, dispositifs jeunes entreprises), **réglementation des paiements** (BCEAO), **coûts réels** du juridique et de la société (estimations).
5. **Procédures APIEx** : sources datées de 2014 ; revérifier sur le guichet.

## E. Audit des lettres, des documents 10 à 17 et du plan de lancement

Méthode : chaque affirmation sur le produit a été recoupée avec le code (menus du back-office, canaux de notification, durées de purge, types de pièces), les dates ont été vérifiées (jours de la semaine, délais), les calculs recalculés.

| Gravité | Constat | Correction |
|---|---|---|
| Moyenne | Document 16 : des pages du back-office étaient mal nommées (« Conducteurs », « Abus » au lieu de « Dossiers conducteurs », « Comportements ») | Libellés alignés sur le menu réel ; PDF régénéré |
| Moyenne | Le registre des traitements (documents 3, 10 et dossier de consultation) ne mentionnait pas l'acceptation horodatée des textes juridiques | Ligne ajoutée aux trois documents ; PDF régénérés |
| Basse | Document 12 : « push, avec SMS de secours » laissait croire à un envoi simultané ; le SMS part seulement si le push est impossible | Formulation corrigée et consigne ajoutée (notifications activées, appareil enregistré) |
| Basse | Document 17 : la tâche « intégrer l'acceptation des textes » est réalisée dans le code ; il reste à faire valider les textes | Tâche reformulée (validation des textes, version, drapeau de production) |

Vérifié et exact : alerte d'urgence avec SMS de secours pour les types critiques ; durée de 2 minutes contre les doublons d'alerte ; jours de la semaine des dates du plan (19/10/2026, 8/01/2027, 18/01/2027 sont bien des lundis ou vendredi annoncés) ; calcul de la note pondérée du document 15.

## F. Audit de l'acceptation des textes dans l'application, de la purge et du fournisseur SMS

Revue de code indépendante (agent de revue) sur le code ajouté, puis correction de **toutes** les anomalies, du plus au moins grave. Aucune anomalie critique ou haute n'a été trouvée ; le garde suit bien l'authentification, la migration correspond au modèle, et la purge ne peut pas violer de clé étrangère ni toucher les notifications en file, les urgences non traitées ou les signalements ouverts.

| # | Gravité | Constat | Correction | Test |
|---|---|---|---|---|
| 1 | Moyenne | Un point d'accès SMS en `http://` était accepté en production : le jeton et les codes de connexion auraient circulé en clair | `https://` exigé en production | Configuration |
| 2 | Moyenne | Écran « Devenir conducteur » : si la charte change pendant que l'application est ouverte, chaque tentative renvoyait l'ancienne version et échouait en boucle | Sur erreur 409 : textes rechargés et case décochée | Mobile |
| 3 | Moyenne | La purge supprimait au bout d'un an des messages cités par un signalement encore ouvert ou récent : la preuve disparaissait en silence | Messages cités (ou de la réservation visée) conservés tant que le signalement est ouvert ou plus récent que sa durée de conservation | Intégration (vraie base) |
| 4 | Basse | Modifier son profil effaçait l'état d'acceptation côté application : un conducteur déjà conforme revoyait la charte | L'état est conservé après la modification | Mobile |
| 5 | Basse | Un seul fichier impossible à supprimer bloquait la purge de toutes les pièces refusées, chaque nuit | Chaque pièce traitée séparément, erreur journalisée, ordre stable | Intégration |
| 6 | Basse | La position d'un trajet encore en cours pouvait être purgée après 24 h | Positions des trajets en cours conservées | Intégration |

Autres points traités pendant la conception : exigence d'acceptation désactivée par défaut hors production (documentée) ; démarrage refusé en production tant que les textes ne sont pas déclarés validés par l'avocat, avec une dérogation explicite pour la préproduction qui laisse la bannière « provisoire » ; aucune dérive entre la migration et le modèle de données (vérifiée).

Reste à votre charge (non corrigeable par du code) : la **validation juridique des textes**, qui conditionne le passage du drapeau de validation et donc la production.

## D. Verdict
Le dossier est **complet et cohérent avec le produit**, et les écarts qui relevaient de moi sont corrigés (purge de conservation, chiffres, acceptation des textes, documents de gestion). **Il ne constitue ni un avis juridique ni un avis fiscal ou d'assurance.** Les écarts B1 et B2 et les validations du § C sont les vrais bloquants avant une ouverture au public.
