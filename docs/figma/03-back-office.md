# PROMPT 03 — Back-office (à coller après validation du site public)

> Construis le back-office web de Covoiturage Bénin en **1440 × 900** (variante 1024 pour tablette). Vouvoiement. Mode clair. Interface **dense, calme, sans aucun mouvement de révélation**. Corps de texte 15 px autorisé pour la densité (tout le reste suit le design system). Un cadre par page : `A01 – Tableau de bord`, etc.

## Principes

- Outil de travail, pas de vitrine : tableaux lisibles, filtres visibles, actions explicites, jamais de décoration.
- Tableaux : rayon 0, filet 1 px (`border`), en-tête sur `bg-subtle`, ligne survolée sur `accent-soft`, chiffres tabulaires, cellules de statut en badges (libellé + couleur).
- Actions destructrices ou sensibles : **modale de confirmation** qui rappelle la conséquence ; le motif est obligatoire pour refuser un dossier, fermer un signalement ou suspendre un compte.
- Chaque action sensible écrit au **journal d'audit** : l'interface le dit (« Cette action sera enregistrée »).
- Données personnelles : numéros de téléphone masqués par défaut, bouton « Afficher » journalisé.

## Structure

Barre latérale gauche (240 px, repliable) + en-tête (recherche globale, rôle de l'administrateur, déconnexion) + zone de contenu. Les entrées visibles dépendent du rôle.

**Rôles** : SUPER_ADMIN, SUPPORT, VERIFICATION, MODERATION, FINANCE. Montrer une page `A15 Rôles et accès` avec la matrice des droits, et deux cadres montrant la barre latérale d'un rôle restreint (VERIFICATION, MODERATION).

## Pages

| Page | Contenu |
|---|---|
| **A00 Connexion** | Téléphone ou identifiant administrateur + code, message de sécurité, journalisation. |
| **A01 Tableau de bord** | Quatre indicateurs (dossiers à examiner, signalements ouverts, urgences non traitées, trajets du jour), liste « À traiter maintenant » triée par urgence, graphiques sobres (trajets sur 30 jours, délai moyen d'examen). Données de démonstration étiquetées. |
| **A02 Dossiers conducteurs** | Tableau : conducteur, statut (SUBMITTED, UNDER_REVIEW, VERIFIED, TO_COMPLETE, REJECTED), documents, expiration, date de dépôt, examinateur. Filtres par statut et par échéance. |
| **A03 Examen d'un dossier** | Deux colonnes : visionneuse de document (pièce d'identité, permis, carte grise, assurance, autre) à gauche, liste de contrôle et décision à droite (Valider, Demander des compléments avec motif, Refuser avec motif). Historique des décisions. Date d'expiration par document. |
| **A04 Utilisateurs** | Recherche, filtres, tableau ; fiche : profil, rôles, réservations, signalements reçus et émis, textes acceptés (versions, dates), actions : suspendre, réactiver (motif obligatoire). |
| **A05 Trajets** | Tableau et détail : statut (SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED), conducteur, passagers, réservations, historique. Annulation administrative avec motif. |
| **A06 Signalements** | File avec statut (OPEN, IN_REVIEW, RESOLVED, DISMISSED), motif (sécurité, harcèlement, conduite dangereuse, fraude, absence, participation excessive, autre), ancienneté. Détail : parties, éléments joints (messages signalés conservés comme preuves), décisions, notes internes, actions. |
| **A07 Urgences** | File prioritaire, ancienneté en évidence (rouge sobre au-delà d'un seuil), détail : personne, trajet, **position facultative** (« Position non transmise » est un cas normal), contacts, journal de prise en charge. Rappel : l'équipe ne peut pas intervenir sur place, elle contacte la personne et les secours. |
| **A08 Comportements** | Alertes de comportement (annulations répétées, absences, participation excessive), tableau, actions de suivi. |
| **A09 Avis à modérer** | File d'avis signalés, aperçu, actions : conserver, masquer (motif). |
| **A10 Points de rendez-vous** | Liste des lieux (Étoile Rouge, Place Jean Bayol…), carte de démonstration, ajout, modification, désactivation. |
| **A11 Exports** | Choix du jeu de données, période, format, **motif d'export obligatoire**, rappel des règles de confidentialité, historique des exports. |
| **A12 Paramètres** | Participation recommandée (50 FCFA/km, minimum 300, maximum 5 000, arrondi 50), délai de réponse du conducteur, numéros d'urgence **(valeurs de départ à valider)**, durées de conservation, textes légaux en vigueur (versions). Chaque changement demande un motif. |
| **A13 Administrateurs** | Liste, invitation, rôle, désactivation. |
| **A14 Journal d'audit** | Tableau inaltérable : date, administrateur, action, objet, motif, adresse ; filtres ; export. |
| **A15 Rôles et accès** | Matrice des droits par rôle. |
| **A16 États** | Chargement, vide, erreur, refus d'accès (403), session expirée. |

## Composants propres au back-office

Barre latérale, tableau de données (tri, filtres, sélection, pagination), carte d'indicateur, visionneuse de document, fil de décision (timeline), modale de confirmation avec motif, panneau latéral de détail, badge de statut (palette de statuts du maître), bandeau d'alerte système, champ de recherche globale.

## Prototype

Parcours à relier : « Examiner et valider un dossier conducteur », « Traiter un signalement », « Prendre en charge une urgence », « Modifier un paramètre avec motif ». Aucun mouvement de révélation ; transitions limitées à 140–240 ms (panneau latéral, modale).
