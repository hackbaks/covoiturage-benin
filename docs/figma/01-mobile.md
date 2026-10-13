# PROMPT 01 — Application mobile (à coller après le prompt maître, une fois les fondations validées)

> Construis l'application mobile Android/iOS en **cadres de 390 × 844** (variante 360 × 800 pour les écrans denses), en réutilisant **uniquement** les composants et variables de la page « Composants ». Tutoiement. Mode clair. Aucune ombre, aucun paiement, aucun mouvement de révélation. Un cadre par écran, nommé `M01 – Accueil`, etc. Fais-le en **quatre lots** ; après chaque lot, donne la liste de contrôle du prompt maître et attends « suite ».

## Navigation réelle (barre de 4 onglets, 56 dp + zone de sécurité)

**Accueil · Réservations · Conduire · Profil.** Icône + libellé, onglet actif en `accent` avec fond `accent-soft` et trait supérieur de 2 px. Pas d'onglet Messages ni Notifications : le chat s'ouvre depuis une réservation, les notifications depuis une cloche en en-tête d'Accueil.

## Lot 1 — Entrée et compte

| Écran | Contenu et règles |
|---|---|
| **M01 Accueil (invité)** | Titre court « Partagez un trajet que vous faites déjà. » Deux actions : « Rechercher un trajet », « Publier mon trajet ». Trois étapes (Chercher, Réserver, Partager les frais). Bandeau « Pilote Porto-Novo ↔ Cotonou ». Lien « Comment ça marche ». |
| **M02 Connexion** | Champ téléphone avec préfixe `+229` fixe (10 chiffres, format `01 00 00 00 00`), bouton « Recevoir le code ». Aide : « Nous t'envoyons un code par SMS. Aucun mot de passe. » Lien vers conditions et confidentialité. États : numéro invalide, envoi en cours, trop de tentatives. |
| **M03 Code SMS** | 6 cases OTP, saisie automatique, compte à rebours de renvoi (60 s), « Changer de numéro ». Bannière de démonstration « Code de démonstration : 123456 ». États : code faux, code expiré, trop d'essais. |
| **M04 Acceptation des textes** | Après la première connexion. Trois cases séparées et non pré-cochées : Conditions d'utilisation, Politique de confidentialité (obligatoires). Chaque texte s'ouvre en lecture (Geist). Bandeau « Version provisoire, en cours de relecture ». Bouton actif seulement quand les cases requises sont cochées. |
| **M05 Profil à compléter** | Prénom, nom, photo facultative. Une seule question par écran si possible. |
| **M06 Lecture d'un texte juridique** | Titre, version, date, sommaire, corps en `reading` (Geist 16/26), bandeau provisoire. |

## Lot 2 — Passager : trouver et réserver

| Écran | Contenu et règles |
|---|---|
| **M10 Accueil (connecté)** | Carte « Prochain trajet » (si existe), formulaire de recherche (Départ, Destination avec inversion, Date, Heure, Places), raccourcis « Domicile → Travail » mémorisés, trajets récents. Cloche de notifications en en-tête. |
| **M11 Recherche : lieux** | Saisie avec autocomplétion (liste de lieux, pas de carte intégrée), lieux récents, « Utiliser ma position » avec demande de permission expliquée. |
| **M12 Résultats (Liste)** | Contrôle Liste/Carte, filtres en feuille basse (heure, prix maximum, places, conducteur vérifié, détour maximum), tri (Meilleure compatibilité, Heure, Participation). Carte de trajet : horaires, itinéraire, **participation en FCFA**, places, conducteur vérifié, pastille de compatibilité (« Très compatible »). États : chargement (squelettes), aucun résultat (propose d'élargir l'heure ou de créer une alerte), erreur réseau. |
| **M13 Résultats (Carte)** | Carte de démonstration, marqueurs de départ, arrivée et point de rendez-vous, carte du trajet sélectionné en bas. |
| **M14 Détail du trajet** | Itinéraire, point de rendez-vous précis, participation avec règle (« Montant maximal autorisé : X FCFA »), conducteur (identité, avis, trajets, vérification), véhicule, règles du trajet, **bloc compatibilité** (2 à 4 raisons, mention « indicatif »), bouton « Réserver une place » fixe en bas. |
| **M15 Compatibilité détaillée** | Feuille basse expliquant chaque raison. Texte : « Ce score aide à comparer, il ne mesure ni la sécurité ni la fiabilité du conducteur. » |
| **M16 Récapitulatif de réservation** | Compteur de places, point de rendez-vous, participation (« Réglée directement au conducteur, pas dans l'application »), message facultatif, conditions d'annulation. Bouton « Envoyer la demande ». **Pas de paiement.** |
| **M17 Demande envoyée** | État « En attente de la réponse du conducteur », délai de réponse affiché, référence `RES-DEMO-0042`, actions : « Voir ma réservation », « Annuler la demande ». |
| **M18 Mes réservations** | Onglets : À venir, Terminées, Annulées. Carte avec statut (demandé, confirmé, refusé, expiré, annulé, terminé) et action suivante. |
| **M19 Détail de réservation** | Une variante par statut. Confirmé : point de rendez-vous, heure, conducteur, boutons « Écrire au conducteur », « Partager mon trajet », « Annuler ». Refusé et expiré : alternatives proposées. |
| **M20 Annulation** | Motif (liste), conséquences en clair, confirmation. |
| **M21 Avis** | Note 1 à 5, critères (ponctualité, conduite, courtoisie), commentaire. Proposé après un trajet terminé. |

## Lot 3 — Conducteur

| Écran | Contenu et règles |
|---|---|
| **M30 Conduire (non conducteur)** | Présentation, 4 étapes (Charte, Identité et permis, Véhicule, Examen). Bouton « Devenir conducteur ». |
| **M31 Charte du conducteur** | Lecture + case d'acceptation versionnée. Bandeau provisoire. |
| **M32 Dossier : statut** | Une variante par statut : brouillon, en cours d'examen, vérifié, à compléter (avec motif de l'examinateur), refusé (motif, possibilité de refaire), expirant bientôt, expiré. |
| **M33 Dossier : documents** | Cinq documents : pièce d'identité, permis de conduire, carte grise, assurance, autre. Chaque ligne : statut, date d'expiration, action. Espaces de dépôt neutres. |
| **M34 Véhicule** | Marque, modèle, couleur, plaque, nombre de places passagers. |
| **M35 Conduire (conducteur vérifié)** | Prochain trajet, demandes en attente (avec compte à rebours), bouton « Publier un trajet ». |
| **M36 Publier : itinéraire** | Départ, arrivée, points de rendez-vous. |
| **M37 Publier : horaire et récurrence** | Date, heure, ponctuel ou récurrent (jours, période de validité). |
| **M38 Publier : places et participation** | Places, participation **recommandée** avec explication du calcul, plafond, curseur borné. Message : « Tu partages des frais, tu ne fixes pas un tarif de transport. » |
| **M39 Publier : récapitulatif** | Aperçu tel que le verra le passager, bouton « Publier ». Écran de réussite avec lien de partage. |
| **M40 Demandes reçues** | Liste, détail passager (initiales, avis, profil), « Accepter » / « Refuser » avec motif facultatif, compte à rebours. |
| **M41 Gérer un trajet** | Modifier, annuler (avec confirmation et conséquences pour les passagers), démarrer, terminer. États : programmé, en cours, terminé, annulé. |
| **M42 Trajet en cours** | Itinéraire, passagers, bouton Sécurité en évidence, bouton « Terminer le trajet ». |

## Lot 4 — Communication, sécurité, profil

| Écran | Contenu et règles |
|---|---|
| **M50 Chat de réservation** | Messages groupés par jour, messages rapides (« Je suis en route. », « Je suis arrivé », « Où êtes-vous ? », « Retard de 5 minutes »), saisie, signalement d'un message. Numéros masqués. Chat fermé après le trajet (état). |
| **M51 Notifications** | Liste datée : demande reçue, réservation confirmée, refusée, rappel de départ, document à renouveler. Lues et non lues. |
| **M60 Sécurité** | Hub : Partager mon trajet, Signaler, Bloquer, Alerte d'urgence, Conseils. |
| **M61 Partager mon trajet** | Lien temporaire, durée, contact, aperçu de ce que le proche voit. |
| **M62 Signaler** | Motifs : sécurité, harcèlement, conduite dangereuse, fraude, absence, participation excessive, autre ; description ; confirmation avec délai de traitement. |
| **M63 Alerte d'urgence** | Écran rouge sobre (`#FCE7E3` / `#A22E27`), **texte obligatoire** : « L'équipe est prévenue mais ne peut pas intervenir sur place. En cas de danger, appelle toi-même les secours. » Boutons d'appel 117, 118, 112 (mention « numéros à valider »), bouton « Envoyer l'alerte avec ma position », variante sans position (« Envoyer l'alerte sans position »). États : envoi, envoyée, échec avec nouvel essai. |
| **M64 Bloquer** | Confirmation et effets. |
| **M70 Profil** | Identité, rôles (passager, conducteur), statut de vérification, accès : Mes informations, Documents, Véhicule, Textes acceptés (versions et dates), Notifications, Aide, Confidentialité, Déconnexion. |
| **M71 Modifier le profil** | Champs, photo. |
| **M72 Confidentialité** | Exporter mes données, supprimer mon compte (explication de la conservation légale, confirmation en deux temps). |
| **M73 Aide** | Questions fréquentes, contact, mentions sur la vérification et la sécurité. |

## Règles transverses mobile

- Chaque liste a ses états : chargement (squelette), vide (avec action), erreur (avec « Réessayer »), hors connexion (bandeau discret).
- Pas de bouton « Payer », pas de « Commander », pas de ton publicitaire.
- Écrans transactionnels (M16 à M20, M03, M33, M40, M50, M60 à M64) : aucune animation d'entrée.
- Feuilles basses : rayon 8 px en haut, poignée, ombre autorisée.
- Prototype : relier les écrans selon les parcours « Rechercher → Réserver → Chat », « Devenir conducteur → Publier → Accepter une demande » et « Alerte d'urgence ».
