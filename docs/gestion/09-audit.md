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
| 1 | **Haute** | La **charte du conducteur** (doc 4C) doit être « acceptée à l'activation du mode conducteur », mais l'application ne recueille aucune acceptation horodatée | Nécessite le texte final validé par l'avocat et une migration de base. À faire après validation du texte |
| 2 | **Haute** | Les **CGU et la politique de confidentialité** ne sont pas affichées dans l'application | Idem : textes à valider avant intégration. Le consentement existe (`POST /users/consent`, date enregistrée) mais sans version du texte accepté |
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

## D. Verdict
Le dossier est **complet et cohérent avec le produit**, et les écarts qui relevaient de moi sont corrigés (purge de conservation, chiffres). **Il ne constitue ni un avis juridique ni un avis fiscal ou d'assurance.** Les écarts B1 et B2 et les validations du § C sont les vrais bloquants avant une ouverture au public.
