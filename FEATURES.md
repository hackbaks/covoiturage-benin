# Covoiturage Bénin — Spécifications fonctionnelles

**Version:** 1.0  
**Dernière mise à jour:** 2026-10-12  
**État:** Implémenté côté API, back-office et mobile ; non éprouvé en conditions réelles (voir limites dans les rapports)

---

## Vue d'ensemble

Cette feuille de route trace l'implémentation des 14 spécifications fonctionnelles de la plateforme de covoiturage. Chaque fonctionnalité est liée à ses composants (API, back-office, mobile), ses dépendances et son état de développement.

| # | Spécification | Composants | Priorité | État |
|---|---|---|---|---|
| 1 | Fixation libre des prix + commission | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 2 | Vérification d'identité des utilisateurs | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 3 | Identification et vérification des véhicules | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 4 | Évaluation réciproque après chaque trajet | API, Mobile, Admin | P2 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 5 | Paiement intégré + prélèvement commission | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 6 | Publication libre des trajets | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 7 | Recherche de trajets et mise en correspondance | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 8 | Réservation et confirmation des trajets | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 9 | Annulation des réservations et trajets | API, Mobile, Admin | P2 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 10 | Recherche automatique d'un trajet de remplacement | API, Mobile, Admin | P3 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 11 | Notifications et suivi des opérations | API, Mobile, Admin | P2 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 12 | Historique des trajets et transactions | API, Mobile, Admin | P2 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 13 | Gestion des incidents et réclamations | API, Mobile, Admin | P3 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |
| 14 | Sécurité et fiabilité des transactions | API, Mobile, Admin | P1 | Implémenté (à valider sur appareil, connecteur de paiement réel absent) |

---

## 1. Fixation libre des prix et commission de la plateforme

### Objectif
Permettre aux conducteurs de fixer librement le prix de leurs trajets, tandis que la plateforme prélève une commission transparente.

### Spécifications détaillées

**1.1 — Modèle de tarification**
- Chaque trajet a un prix (montant par passager) fixé librement par le conducteur
- L'application n'impose aucun tarif minimum ni maximum
- Aucun calcul automatique de prix basé sur la distance, la durée ou le coût estimé
- Seul le prix défini par le conducteur est affiché aux passagers

**1.2 — Commission de la plateforme**
- Définition : montant fixe ou pourcentage prélevé sur chaque transaction
- Visibilité : clairement communiqué aux utilisateurs (conducteur et passager)
- Calcul : effectué lors du paiement, avant reversement au conducteur
- Configuration : paramétrable par l'administrateur dans le back-office

**1.3 — Affichage des prix**
- Conducteur : saisie du prix par trajet (interface mobile)
- Passager : visualisation du prix total = (prix trajet × places) + frais éventuels
- Admin : suivi des prix moyens, des commissions collectées

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /trips` : créer trajet avec prix fixe | À faire |
| **API** | `GET /trips/:id` : afficher prix + montants de commission | À faire |
| **API** | `GET /commissions/config` : récupérer politique tarifaire | À faire |
| **API** | `POST /commissions/config` : configurer commission (admin) | À faire |
| **Mobile** (Conducteur) | Écran de création de trajet : champ de saisie de prix | À faire |
| **Mobile** (Passager) | Affichage du prix total = prix trajet + commission visible | À faire |
| **Admin** | Dashboard : statistiques sur les prix et commissions | À faire |

### Dépendances
- Spécification 5 (Paiement intégré) : les prix alimentent le calcul du paiement
- Spécification 6 (Publication de trajets) : le prix est part du trajet publié

### Validation
- [ ] Conducteur peut publier un trajet avec un prix quelconque (nul, élevé)
- [ ] Passager voit le prix + la commission avant de réserver
- [ ] Admin peut modifier la commission et elle s'applique aux nouveaux paiements
- [ ] Historique des transactions affiche prix du trajet et commission déduite

---

## 2. Vérification de l'identité des utilisateurs

### Objectif
Renforcer la confiance entre utilisateurs et réduire les usurpations d'identité par une vérification documentée.

### Spécifications détaillées

**2.1 — Documents acceptés**
- Carte nationale d'identité (en cours de validité)
- Passeport
- Tout autre document officiel d'identification accepté par la plateforme

**2.2 — Processus de vérification**
- L'utilisateur télécharge une photo/scan du document officiel
- La plateforme stocke le document de manière sécurisée
- Un administrateur (ou un système automatisé) valide ou rejette la demande
- L'utilisateur est notifié du résultat

**2.3 — Statut de vérification**
- Non vérifié (défaut)
- En attente de vérification (document reçu, en cours d'examen)
- Vérifié (document accepté, identité confirmée)
- Rejeté (document refusé, utilisateur averti)
- Le statut est visible sur le profil public de l'utilisateur

**2.4 — Sécurité et conformité**
- Les documents sont stockés hors de la base de données principale, chiffrés
- Accès restreint : administrateur et utilisateur propriétaire seulement
- Conservation limitée selon les exigences légales (APDP Bénin)
- Purge automatique des documents rejetés après délai

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /identity/verify` : soumettre document de vérification | À faire |
| **API** | `GET /users/:id/identity-status` : récupérer statut de vérification | À faire |
| **API** | `GET /identity/pending` : liste des demandes en attente (admin) | À faire |
| **API** | `POST /identity/approve/:id` : valider une identité (admin) | À faire |
| **API** | `POST /identity/reject/:id` : rejeter une identité (admin) | À faire |
| **Mobile** (Utilisateur) | Écran de vérification d'identité : télécharger document | À faire |
| **Mobile** (Tous) | Affichage du badge "Vérifié" sur le profil | À faire |
| **Admin** | Page de gestion des vérifications d'identité | À faire |
| **Storage** | Stockage sécurisé des documents (cloud chiffré) | À faire |

### Dépendances
- Système d'authentification (utilisateurs)
- Spécification 3 (Vérification véhicules) : même processus d'approbation

### Validation
- [ ] Utilisateur peut télécharger un document depuis le mobile
- [ ] Document est chiffré et accessible seulement à l'admin et l'utilisateur
- [ ] Badge "Vérifié" apparaît sur le profil après approbation
- [ ] Utilisateurs voient le statut "Vérifié" des conducteurs/passagers
- [ ] Documents sont purgés après délai si rejetés

---

## 3. Identification et vérification des véhicules

### Objectif
Permettre la vérification des véhicules des conducteurs pour renforcer la confiance et la sécurité.

### Spécifications détaillées

**3.1 — Informations du véhicule**
- Marque et modèle
- Couleur
- Numéro d'immatriculation
- Une ou plusieurs photographies récentes du véhicule

**3.2 — Justificatifs complémentaires (optionnels)**
- Carte grise ou document d'immatriculation
- Assurance automobile (si exigée)
- Contrôle technique (si applicable)

**3.3 — Processus de vérification**
- Le conducteur renseigne les informations et télécharge des photos
- La plateforme stocke et valide ces informations
- Un administrateur (ou système) valide la vérification
- Le véhicule est marqué comme "Vérifié" ou "En attente"

**3.4 — Visibilité**
- Informations du véhicule affichées dans chaque annonce de trajet
- Passagers peuvent consulter les détails et les photos avant réservation
- Badge "Véhicule vérifié" visible sur les trajets

**3.5 — Identification du véhicule**
- Les passagers doivent pouvoir reconnaître le véhicule au départ
- Photos claires montrant la couleur, la marque et l'immatriculation

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /vehicles` : créer véhicule avec infos et photos | À faire |
| **API** | `GET /vehicles/:id` : récupérer détails du véhicule | À faire |
| **API** | `GET /vehicles/:id/verification` : statut de vérification | À faire |
| **API** | `POST /vehicles/:id/verify` : valider véhicule (admin) | À faire |
| **API** | `POST /vehicles/:id/photos` : ajouter/remplacer photos | À faire |
| **Mobile** (Conducteur) | Écran de création/édition de véhicule | À faire |
| **Mobile** (Conducteur) | Téléchargement de photos du véhicule | À faire |
| **Mobile** (Passager) | Affichage des détails du véhicule sur l'annonce | À faire |
| **Mobile** (Passager) | Galerie photo du véhicule | À faire |
| **Admin** | Page de gestion des véhicules à vérifier | À faire |

### Dépendances
- Spécification 6 (Publication de trajets) : véhicule lié à chaque trajet
- Spécification 8 (Réservation) : affichage des infos véhicule

### Validation
- [ ] Conducteur peut créer un véhicule avec photos
- [ ] Passager voit les photos et infos avant de réserver
- [ ] Badge "Vérifié" apparaît après approbation admin
- [ ] Informations du véhicule sont immuables (audit trail)

---

## 4. Évaluation réciproque après chaque trajet

### Objectif
Permettre une notation réciproque conducteur ↔ passagers pour construire la réputation.

### Spécifications détaillées

**4.1 — Système de notation**
- Échelle : 1 à 5 étoiles
- Critères évalués : ponctualité, comportement, respect des engagements, communication, qualité du trajet
- Commentaires optionnels

**4.2 — Processus d'évaluation**
- Disponible après la fin du trajet (statut = "Complété")
- Seuls les participants au trajet peuvent évaluer
- Délai : évaluations possibles pendant 7 jours après le trajet (configurable)
- Évaluations réciproques : conducteur → passagers et passagers → conducteur

**4.3 — Réputation et profil**
- Note moyenne affichée sur le profil (ex. : "4.8 / 5")
- Nombre d'évaluations visible
- Historique des commentaires récents visible
- Impact sur la visibilité : trajets de conducteurs mal notés peuvent être déprioritisés

**4.4 — Contrôle et modération**
- Modération des commentaires (spam, insultes)
- Possibilité de disputer une évaluation
- Admin peut supprimer des évaluations abusives

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /trips/:id/ratings` : soumettre une évaluation | À faire |
| **API** | `GET /users/:id/ratings` : récupérer les notes d'un utilisateur | À faire |
| **API** | `GET /users/:id/rating-summary` : résumé des évaluations (avg, count) | À faire |
| **API** | `DELETE /ratings/:id` : supprimer une évaluation (admin) | À faire |
| **Mobile** (Conducteur/Passager) | Écran d'évaluation après trajet | À faire |
| **Mobile** (Tous) | Affichage de la note moyenne sur le profil | À faire |
| **Mobile** (Tous) | Affichage des commentaires récents | À faire |
| **Admin** | Modération des commentaires | À faire |

### Dépendances
- Spécification 8 (Réservation) : lien aux trajets réalisés
- Spécification 12 (Historique) : historique des évaluations

### Validation
- [ ] Utilisateur peut noter après un trajet réalisé
- [ ] Note moyenne s'affiche sur le profil
- [ ] Seuls les participants au trajet peuvent noter
- [ ] Commentaires abusifs sont modérés

---

## 5. Paiement intégré à l'application et prélèvement de la commission

### Objectif
Sécuriser les transactions, prélever la commission, et reverser le conducteur via une intégration paiement.

### Spécifications détaillées

**5.1 — Méthodes de paiement**
- Mobile Money (Orange Money, MTN Money, Moov Money au Bénin)
- Carte bancaire (futur)
- Porte-monnaie numérique (futur)

**5.2 — Flux de paiement**
1. Passager sélectionne un trajet et confirme la réservation
2. Montant = (prix trajet × nombre de places) + commission (si facturé au passager)
3. Système demande autorisation/paiement via prestataire
4. Transaction enregistrée avec timestamp, ID transaction, montants

**5.3 — Conservation et reversement des fonds**
- Fonds préservés provisoirement (escrow) pendant le trajet
- Après réalisation du trajet : montant dû au conducteur = prix trajet - commission
- Reversement au conducteur selon le calendrier configuré
- Commission conservée par la plateforme

**5.4 — Gestion des erreurs et litiges**
- Doubles paiements : détectés et évités (idempotence)
- Échecs de transaction : notification à l'utilisateur, possibilité de relancer
- Remboursements : en cas d'annulation selon politique définie
- Litiges : suspension du reversement jusqu'à résolution (voir spec 13)

**5.5 — Conformité**
- Déclaration des transactions (APDP, impôts)
- Respect des normes de sécurité PCI-DSS (si cartes)
- Chiffrement des données sensibles
- Logs d'audit complets

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /payments/process` : créer un paiement | À faire |
| **API** | `GET /payments/:id` : récupérer statut d'un paiement | À faire |
| **API** | `POST /payments/:id/refund` : effectuer un remboursement | À faire |
| **API** | `GET /payouts` : liste des reversements conducteur | À faire |
| **API** | `POST /payouts/schedule` : configurer le calendrier de reversement (admin) | À faire |
| **API** | `GET /transactions/audit` : logs d'audit des transactions (admin) | À faire |
| **Mobile** (Passager) | Écran de confirmation de paiement avant réservation | À faire |
| **Mobile** (Passager) | Affichage du statut du paiement | À faire |
| **Mobile** (Conducteur) | Écran des reversements reçus | À faire |
| **Admin** | Dashboard financier : paiements, commissions, reversements | À faire |
| **Integration** | Connecteur Mobile Money (Orange Money, MTN, Moov) | À faire |

### Dépendances
- Spécification 1 (Prix + commission) : alimentent le calcul du paiement
- Spécification 8 (Réservation) : lié à chaque réservation
- Spécification 9 (Annulation) : gestion des remboursements
- Spécification 13 (Réclamations) : suspension de reversement possible

### Validation
- [ ] Paiement est collecté à la réservation
- [ ] Doubles paiements sont impossibles
- [ ] Commission est déduite automatiquement
- [ ] Conducteur voit les montants à recevoir avant reversement
- [ ] Tous les paiements sont traçables dans l'historique
- [ ] Remboursements en cas d'annulation sont appliqués

---

## 6. Publication libre des trajets par les conducteurs

### Objectif
Permettre aux conducteurs de publier des trajets avec des informations complètes et claires.

### Spécifications détaillées

**6.1 — Informations obligatoires**
- Lieu de départ (adresse ou point de repère)
- Destination (adresse ou point de repère)
- Date de départ
- Heure de départ
- Nombre de places disponibles
- Prix par passager (fixé librement par le conducteur)
- Véhicule utilisé (sélection parmi les véhicules du conducteur)

**6.2 — Informations optionnelles**
- Étapes intermédiaires (arrêts prévus)
- Description/commentaires (ex. : "Pas de musique forte", "Véhicule climatisé")
- Préférences passagers (fumeurs/non-fumeurs, musique, etc.)

**6.3 — Validation et publication**
- Vérification des champs obligatoires
- Vérification que le conducteur a un véhicule actif
- Publication immédiate ou planification pour une date future
- Statut du trajet : "Actif" (en recherche de passagers), "Complet" (places épuisées), "Annulé", "Réalisé", "Archivé"

**6.4 — Affichage et durée**
- Trajet visible dans les résultats de recherche
- Durée de visibilité : configurable (ex. : jusqu'à date de départ ou X jours avant)
- Archivage automatique après réalisation ou date passée

**6.5 — Modification et suppression**
- Conducteur peut modifier un trajet tant qu'il y a des places et pas de réseau confirmé
- Suppression possible si pas de réservation
- Annulation si réservations existantes (voir spec 9)

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /trips` : créer un trajet | À faire |
| **API** | `GET /trips/:id` : récupérer détails d'un trajet | À faire |
| **API** | `PUT /trips/:id` : modifier un trajet | À faire |
| **API** | `DELETE /trips/:id` : supprimer un trajet (si aucune réservation) | À faire |
| **API** | `GET /trips` : lister les trajets du conducteur | À faire |
| **API** | `POST /trips/:id/publish` : publier un trajet brouillon | À faire |
| **API** | `POST /trips/:id/archive` : archiver un trajet | À faire |
| **Mobile** (Conducteur) | Écran de création de trajet (formulaire) | À faire |
| **Mobile** (Conducteur) | Écran de modification d'un trajet | À faire |
| **Mobile** (Conducteur) | Liste de mes trajets (passés, futurs) | À faire |
| **Admin** | Dashboard : liste de tous les trajets publiés | À faire |

### Dépendances
- Spécification 1 (Prix) : le prix est défini ici
- Spécification 3 (Véhicules) : sélection du véhicule
- Spécification 7 (Recherche) : trajets recherchables
- Spécification 8 (Réservation) : accepte les réservations

### Validation
- [ ] Conducteur peut publier un trajet avec tous les infos requises
- [ ] Trajet apparaît immédiatement dans les résultats de recherche
- [ ] Champs non obligatoires peuvent être laissés vides
- [ ] Modification possible avant réservation
- [ ] Trajet est archivé automatiquement après la date

---

## 7. Recherche de trajets et mise en correspondance

### Objectif
Permettre aux passagers de trouver des trajets compatibles et afficher les offres pertinentes.

### Spécifications détaillées

**7.1 — Critères de recherche**
- Lieu de départ (adresse, points de repère, rayon)
- Destination (adresse, points de repère, rayon)
- Date de départ
- Heures (plage horaire acceptable)
- Nombre de passagers (une personne ou groupe)

**7.2 — Algorithme de correspondance**
- Un trajet est compatible si :
  - Le lieu de départ proposé est proche du départ recherché (rayon toléré)
  - La destination proposée est proche de la destination recherchée
  - La date correspond
  - L'heure convient (avec tolérance définie)
  - Nombre de places ≥ nombre de passagers
- Trajets avec étapes intermédiaires sont acceptés s'ils vont dans la bonne direction

**7.3 — Résultats affichés**
- Liste des trajets compatibles, triés par pertinence/distance/prix
- Pour chaque trajet :
  - Prix par passager et coût total estimé
  - Détails du conducteur : nom, photo, note moyenne, statut vérifié
  - Véhicule : marque, modèle, couleur, photos
  - Détails du trajet : départ, destination, heure, places disponibles
  - Étapes intermédiaires si applicables

**7.4 — Filtres optionnels**
- Par prix (max/min)
- Par évaluation du conducteur (note min)
- Par type de véhicule
- Conducteurs vérifiés uniquement
- Horaires précis (arrivée avant X heure)

**7.5 — Sauvegarde des recherches**
- Utilisateur peut sauvegarder une recherche
- Alertes : notifications pour nouveaux trajets correspondants

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `GET /trips/search` : rechercher des trajets | À faire |
| **API** | `POST /trips/search/saved` : sauvegarder une recherche | À faire |
| **API** | `GET /trips/search/saved` : récupérer les recherches sauvegardées | À faire |
| **API** | `GET /trips/search/suggestions` : suggestions auto-complétion (lieux) | À faire |
| **Search Engine** | Index des trajets (Elasticsearch ou PostgreSQL full-text) | À faire |
| **Mobile** (Passager) | Écran de recherche avec critères | À faire |
| **Mobile** (Passager) | Résultats avec filtres et tri | À faire |
| **Mobile** (Passager) | Écran détails d'un trajet (pour réserver) | À faire |
| **Admin** | Dashboard : statistiques de recherche | À faire |

### Dépendances
- Spécification 6 (Publication) : les trajets sont indexés
- Spécification 1 (Prix) : filtre par prix
- Spécification 2 (Vérification identité) : filtre conducteurs vérifiés
- Spécification 3 (Véhicules) : informations affichées dans résultats

### Validation
- [ ] Passager peut chercher par lieu, date, heure
- [ ] Résultats affichent uniquement les trajets compatibles
- [ ] Informations du conducteur et du véhicule sont complètes
- [ ] Filtres fonctionnent correctement
- [ ] Auto-complétion propose les lieux fréquents

---

## 8. Réservation et confirmation des trajets

### Objectif
Permettre aux passagers de réserver une place sur un trajet et confirmer le paiement.

### Spécifications détaillées

**8.1 — Processus de réservation**
1. Passager sélectionne un trajet dans les résultats
2. Affichage du détail : horaire, véhicule, conducteur, prix total
3. Passager confirme le nombre de places et les passagers (noms optionnels)
4. Affichage du montant à payer (prix × places + commission si applicable)
5. Passager lance le paiement
6. Après confirmation du paiement : réservation créée, places déduites

**8.2 — Confirmation et notifications**
- Passager reçoit une confirmation : détails du trajet, montant payé, infos du conducteur
- Conducteur reçoit une notification : nouveau passager, nombre de places restantes
- Affichage du statut : "Confirmée" ou "En attente de paiement"

**8.3 — Actualisation des places**
- Nombre de places disponibles réduit immédiatement après réservation confirmée
- Statut du trajet passe à "Complet" si 0 place restante
- Notification au conducteur si capacité atteinte

**8.4 — Restrictions**
- Un passager ne peut réserver le même trajet qu'une fois
- Un passager ne peut pas réserver un trajet où il est conducteur
- Réservation impossible si le conducteur est la même personne

**8.5 — Modification de réservation**
- Passager peut modifier le nombre de places (avant délai min de X heures avant départ)
- Conducteur peut modifier les détails du trajet (itinéraire, horaire) si accord des passagers

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /reservations` : créer une réservation | À faire |
| **API** | `GET /reservations/:id` : récupérer détails de la réservation | À faire |
| **API** | `GET /reservations` : lister mes réservations (passager/conducteur) | À faire |
| **API** | `PUT /reservations/:id` : modifier une réservation | À faire |
| **API** | `POST /reservations/:id/confirm` : confirmer après paiement | À faire |
| **API** | `GET /trips/:id/available-seats` : nombre de places restantes (real-time) | À faire |
| **Mobile** (Passager) | Écran de confirmation de réservation (avant paiement) | À faire |
| **Mobile** (Passager) | Affichage du montant total et détails du paiement | À faire |
| **Mobile** (Tous) | Confirmation de réservation (écran post-paiement) | À faire |
| **Mobile** (Conducteur) | Notification d'une nouvelle réservation | À faire |
| **Admin** | Dashboard : list des réservations | À faire |

### Dépendances
- Spécification 5 (Paiement) : paiement lors de la réservation
- Spécification 7 (Recherche) : sélection du trajet depuis résultats
- Spécification 6 (Publication) : trajet doit exister
- Spécification 11 (Notifications) : confirmation au passager et conducteur

### Validation
- [ ] Passager peut réserver une place avec paiement
- [ ] Places disponibles sont réduites immédiatement
- [ ] Conducteur reçoit une notification
- [ ] Double réservation est impossible
- [ ] Montant total (prix + commission) est correct

---

## 9. Annulation des réservations et des trajets

### Objectif
Permettre les annulations avec règles claires, pénalités et remboursements.

### Spécifications détaillées

**9.1 — Politique d'annulation**
- **Délai de rétractation** : X heures avant départ (ex. : 2 heures)
- **Pénalité** : configurable (ex. : gratuit jusqu'à 24h avant, 10% après, 50% moins de 2h)
- **Remboursement** : montant payé - pénalité appliquée
- **Statuts** : "Confirmée", "Annulée par passager", "Annulée par conducteur"

**9.2 — Annulation par passager**
- Passager peut annuler tant que le délai permet
- Motif optionnel (ex. : "Changement de plan")
- Montant remboursé = montant payé - pénalité
- Remboursement effectué au compte/portefeuille du passager
- Impact sur réputation : possible pénalité de réputation après X annulations

**9.3 — Annulation par conducteur**
- Conducteur peut annuler le trajet entier si changement important
- Tous les passagers du trajet sont notifiés
- Remboursement intégral pour les passagers (pas de pénalité)
- Impact sur réputation : forte pénalité pour le conducteur

**9.4 — Annulation involontaire**
- Si conducteur ne se présente pas (no-show) : déclenchement du processus de recherche de remplacement (spec 10)
- Si problème technique : suspension de reversement, enquête

**9.5 — Gestion des fonds**
- Remboursements traités dans les 24-48 heures
- Fonds en escrow : réservés jusqu'à confirmation du trajet réalisé
- En cas d'annulation : montant remboursé directement au passager

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /reservations/:id/cancel` : annuler une réservation | À faire |
| **API** | `GET /cancellation-policy` : récupérer politique d'annulation | À faire |
| **API** | `POST /cancellation-policy` : configurer politique (admin) | À faire |
| **API** | `POST /trips/:id/cancel` : annuler un trajet entier | À faire |
| **API** | `POST /refunds` : traiter un remboursement | À faire |
| **API** | `GET /refunds/:id` : statut du remboursement | À faire |
| **Mobile** (Passager) | Bouton "Annuler" sur une réservation confirmée | À faire |
| **Mobile** (Passager) | Écran confirmation d'annulation avec détails de pénalité | À faire |
| **Mobile** (Conducteur) | Bouton "Annuler trajet" | À faire |
| **Mobile** (Tous) | Notification d'annulation et de remboursement | À faire |
| **Admin** | Dashboard : monitoring des annulations et remboursements | À faire |

### Dépendances
- Spécification 5 (Paiement) : traitement du remboursement
- Spécification 8 (Réservation) : annulation de réservation
- Spécification 10 (Remplacement) : si conducteur annule un trajet confirmé
- Spécification 12 (Historique) : enregistrement des annulations

### Validation
- [ ] Passager peut annuler une réservation avant le délai
- [ ] Pénalité est appliquée correctement selon le délai
- [ ] Remboursement est versé au passager
- [ ] Conducteur peut annuler un trajet entier (tous les passagers notifiés)
- [ ] Annulation est enregistrée dans l'historique

---

## 10. Recherche automatique d'un trajet de remplacement

### Objectif
Proposer automatiquement des trajets alternatifs si le conducteur annule ou est indisponible.

### Spécifications détaillées

**10.1 — Déclenchement**
- Conducteur annule un trajet confirmé (avec passagers)
- Conducteur marque le trajet comme "Indisponible" (problème technique, maladie)
- Conducteur ne se présente pas (no-show détecté après heure prévue)

**10.2 — Recherche de remplacement**
- Système recherche automatiquement des trajets alternatifs compatibles
- Critères : même destination, même date, heure proche, places disponibles
- Considérer : trajet départ > départ original, arrivée ≤ arrivée recherchée
- Limiter la recherche : dans un rayon de 30-50 km du départ initial

**10.3 — Présentation au passager**
- Notification immédiate : "Votre trajet a été annulé, voici des alternatives"
- Liste des trajets alternatifs : 1-3 propositions
- Options :
  - Accepter un trajet alternatif → réservation automatique (paiement déjà collecté, pas de surcharge)
  - Demander un remboursement → remboursement intégral
  - Contacter le support

**10.4 — Processus de basculement**
1. Passager sélectionne une alternative
2. Nouvelle réservation créée pour le trajet alternatif
3. Ancien paiement transféré (si montants correspondent) ou remboursement + nouveau paiement
4. Notifications aux deux conducteurs et au passager

**10.5 — Absence de remplacement**
- Si aucun trajet compatible trouvé : remboursement automatique
- Notification au passager : "Aucun trajet alternatif trouvé, remboursement en cours"

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /trips/:id/cancel-with-search` : annuler et chercher remplacement | À faire |
| **API** | `GET /trips/search-alternatives/:id` : chercher trajets alternatifs | À faire |
| **API** | `POST /reservations/:id/transfer` : transférer une réservation | À faire |
| **Background Job** | Recherche automatique de remplacement (asynchrone) | À faire |
| **Mobile** (Passager) | Notification d'annulation avec propositions alternatives | À faire |
| **Mobile** (Passager) | Écran de sélection d'alternative | À faire |
| **Mobile** (Passager) | Confirmation du basculement | À faire |
| **Admin** | Dashboard : suivi des annulations avec remplacement | À faire |

### Dépendances
- Spécification 9 (Annulation) : déclenchement de l'annulation
- Spécification 7 (Recherche) : algorithme de recherche de trajets
- Spécification 8 (Réservation) : création de nouvelle réservation
- Spécification 5 (Paiement) : transfert ou ajustement du paiement

### Validation
- [ ] Système cherche automatiquement des alternatives après annulation
- [ ] Passager reçoit une notification avec propositions
- [ ] Passager peut accepter une alternative et est basculé automatiquement
- [ ] Aucun paiement supplémentaire n'est prélevé sans consentement
- [ ] Remboursement intégral si aucun remplacement trouvé

---

## 11. Notifications et suivi des opérations

### Objectif
Informer les utilisateurs de tous les événements importants via notifications.

### Spécifications détaillées

**11.1 — Types de notifications**
- Publication : "Votre trajet a été publié avec succès"
- Réservation : "Nouveau passager", "Vous avez une réservation confirmée"
- Paiement : "Paiement confirmé", "Erreur de paiement"
- Modification : "L'horaire du trajet a été modifié", "Itinéraire changé"
- Annulation : "Votre réservation a été annulée", "Un passager a annulé"
- Remplacement : "Propositions de trajets alternatifs"
- Trajet : "Le trajet commence dans 30 min", "Trajet terminé"
- Évaluation : "Vous avez été évalué", "Nouvelle note reçue"
- Suivi : "Remboursement effectué", "Reversement reçu"

**11.2 — Canaux de notification**
- Notifications in-app (affichées dans l'application)
- Notifications push (si app mobile avec permission)
- SMS (pour événements critiques : paiement, trajet imminent)
- Email (optionnel, selon préférences utilisateur)

**11.3 — Centre de notification**
- Utilisateur peut consulter toutes les notifications reçues
- Marquer comme lue/non lue
- Archiver ou supprimer des notifications
- Historique conservé 30 jours

**11.4 — Préférences de notification**
- Utilisateur peut activer/désactiver par type
- Horaires de restriction (ex. : pas de notif push après 22h)
- Canaux préférés (push, SMS, email)

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `GET /notifications` : récupérer mes notifications | À faire |
| **API** | `POST /notifications/:id/read` : marquer comme lue | À faire |
| **API** | `GET /notifications/preferences` : préférences de notification | À faire |
| **API** | `PUT /notifications/preferences` : modifier préférences | À faire |
| **API** | `POST /notifications/send` : envoyer une notification (backend) | À faire |
| **Message Queue** | File d'attente pour notifications asynchrones (RabbitMQ, etc.) | À faire |
| **Push Service** | Service de notifications push (Firebase Cloud Messaging) | À faire |
| **SMS Service** | Intégration SMS (Twilio ou prestataire local) | À faire |
| **Email Service** | Intégration email (Sendgrid, Mailgun) | À faire |
| **Mobile** (Tous) | Écran de notification in-app | À faire |
| **Mobile** (Tous) | Permissions pour notifications push | À faire |
| **Admin** | Dashboard : suivi des notifications envoyées | À faire |

### Dépendances
- Spécification 6 (Publication) : notification de publication
- Spécification 8 (Réservation) : notification de réservation
- Spécification 5 (Paiement) : notification de confirmation paiement
- Spécification 9 (Annulation) : notification d'annulation
- Spécification 10 (Remplacement) : notification d'alternatives

### Validation
- [ ] Utilisateur reçoit une notification in-app après chaque événement
- [ ] Notifications push fonctionnent (si permission donnée)
- [ ] SMS envoyé pour événements critiques
- [ ] Centre de notification affiche tous les messages
- [ ] Préférences sont respectées

---

## 12. Historique des trajets et des transactions

### Objectif
Fournir un historique complet accessible et traçable de tous les trajets et transactions.

### Spécifications détaillées

**12.1 — Historique des trajets (Conducteur)**
- Trajets publiés : passés, en cours, futurs
- Nombre de passagers par trajet
- Montants gagnés par trajet
- Statut de chaque trajet

**12.2 — Historique des trajets (Passager)**
- Trajets réservés : passés, en cours, futurs
- Conducteur et véhicule
- Montants payés
- Statut de chaque réservation
- Évaluations données et reçues

**12.3 — Historique des transactions**
- Liste complète des paiements effectués
- Détails : date, montant, trajet, statut, pièce justificative
- Remboursements : date, montant, motif
- Reversements reçus : date, montant, trajet

**12.4 — Filtrage et recherche**
- Par date (plage)
- Par trajet ou conducteur
- Par statut (confirmé, annulé, remboursé)
- Par type (paiement, remboursement, reversement)
- Export en CSV ou PDF

**12.5 — Pièces justificatives**
- Reçus de paiement
- Preuves de trajet (localisation GPS, timestamps)
- Confirmations de remboursement
- Documents d'évaluation

**12.6 — Conformité et archivage**
- Conservation minimum : 7 ans (fiscal)
- Chiffrement des données sensibles
- Accès admin : audit logs
- Anonymisation après délai légal

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `GET /trips/history` : historique des trajets | À faire |
| **API** | `GET /reservations/history` : historique des réservations | À faire |
| **API** | `GET /transactions/history` : historique des transactions | À faire |
| **API** | `GET /transactions/export` : exporter l'historique (CSV, PDF) | À faire |
| **API** | `GET /receipts/:id` : récupérer un reçu | À faire |
| **Database** | Archivage des transactions (partition par date) | À faire |
| **Mobile** (Conducteur) | Écran "Mes trajets" avec historique | À faire |
| **Mobile** (Passager) | Écran "Mes réservations" avec historique | À faire |
| **Mobile** (Tous) | Écran "Transactions" avec détails et export | À faire |
| **Admin** | Dashboard : audit des transactions, archivage | À faire |

### Dépendances
- Spécification 6 (Publication) : trajets publiés
- Spécification 8 (Réservation) : réservations
- Spécification 5 (Paiement) : transactions financières
- Spécification 4 (Évaluation) : évaluations affichées

### Validation
- [ ] Passager peut consulter l'historique de ses réservations
- [ ] Conducteur peut consulter l'historique de ses trajets et revenus
- [ ] Transactions affichent prix, commission, montant net
- [ ] Export en CSV/PDF fonctionne
- [ ] Données sont conservées au moins 7 ans

---

## 13. Gestion des incidents et des réclamations

### Objectif
Permettre aux utilisateurs de signaler des problèmes et résoudre les litiges.

### Spécifications détaillées

**13.1 — Types de signalements**
- Comportement inapproprié (impolitesse, harcèlement)
- Fraude présumée (escroquerie, faux profil)
- Problème de sécurité (trajet dangereux, accident)
- Problème de paiement (double débit, montant incorrect)
- Désaccord sur réservation (conducteur n'a pas confirmé, trajet modifié)
- Véhicule en mauvais état
- GPS/localisation défaillante
- Autre (libre)

**13.2 — Processus de signalement**
1. Utilisateur accède à "Signaler un incident" depuis le trajet
2. Sélectionne la catégorie et la gravité (faible, moyen, critique)
3. Fournit description détaillée et preuves (screenshots, notes, recordings)
4. Incident créé et enregistré immédiatement

**13.3 — Traitement par l'admin**
- Affichage de tous les incidents dans un tableau de bord
- Étapes : "Reçu", "En attente de détails", "En investigation", "Résolu"
- Communication avec les parties concernées (ex. : email, notification)
- Actions possibles :
  - Remboursement partiel/complet
  - Suspension temporaire de compte (conducteur)
  - Modération de contenu
  - Escalade vers autorités si crime

**13.4 — Litiges financiers**
- Si dispute sur un paiement : suspension du reversement au conducteur
- Fonds conservés en escrow jusqu'à résolution
- Admin arbitre selon preuves (GPS, évaluations, messages)
- Remboursement du passager ou reversement au conducteur

**13.5 — Confidentialité et modération**
- Informations confidentielles : documents, noms complets masqués
- Modération des commentaires publics (abus, spam)
- Logs de toute action admin

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | `POST /incidents` : signaler un incident | À faire |
| **API** | `GET /incidents/:id` : récupérer détails d'un incident | À faire |
| **API** | `GET /incidents` : list des incidents (admin) | À faire |
| **API** | `PUT /incidents/:id` : mettre à jour un incident (admin) | À faire |
| **API** | `POST /incidents/:id/message` : ajouter un message à un incident | À faire |
| **API** | `POST /incidents/:id/resolve` : résoudre un incident (admin) | À faire |
| **API** | `POST /disputes/:id/freeze-payout` : geler un reversement | À faire |
| **Mobile** (Tous) | Bouton "Signaler" sur un trajet confirmé | À faire |
| **Mobile** (Tous) | Écran de signalement (formulaire) | À faire |
| **Mobile** (Tous) | Statut du signalement (notification de suivi) | À faire |
| **Admin** | Dashboard complet des incidents et disputes | À faire |
| **Admin** | Outil de communication avec les utilisateurs (messages) | À faire |

### Dépendances
- Spécification 8 (Réservation) : lien au trajet/réservation
- Spécification 5 (Paiement) : suspension/remboursement
- Spécification 11 (Notifications) : suivi des incidents

### Validation
- [ ] Utilisateur peut signaler un incident depuis le trajet
- [ ] Admin reçoit la notification et peut traiter le dossier
- [ ] Reversement peut être gelé en cas de litige
- [ ] Utilisateur reçoit les mises à jour du traitement
- [ ] Résolution documente les actions prises

---

## 14. Sécurité et fiabilité des transactions

### Objectif
Garantir l'intégrité des données, éviter les anomalies et protéger contre les fraudes.

### Spécifications détaillées

**14.1 — Prévention des doubles paiements**
- Idempotence : même requête = même résultat
- Identifiants uniques de transaction (UUID générés côté serveur)
- Vérification du statut avant traitement
- Logging de chaque tentative de paiement

**14.2 — Prévention des doubles réservations**
- Vérification atomique (transaction DB) : places disponibles > 0 ?
- Lock pessimiste sur les places lors de la réservation
- Un passager ne peut réserver qu'une fois le même trajet
- Notification de rejet si places épuisées

**14.3 — Cohérence des statuts**
- États possibles clairement définis (enum)
- Transitions validées (ex. : "Confirmée" → "Annulée" seulement)
- Impossible de revenir en arrière (sauf admin override)
- Audit trail de chaque changement d'état

**14.4 — Reversements justifiés**
- Reversed amount = montant du paiement validé - commission déduite
- Impossible de reverser plus que collecté
- Vérification avant transfert : paiement confirmé, trajet réalisé
- Logs de chaque reversement

**14.5 — Résilience en cas d'interruption**
- Interruption de connexion : transaction en attente de confirmation
- Relance automatique ou manuel
- Échec du prestataire de paiement : notification, possibilité de relancer
- Annulation simultanée par 2 utilisateurs : une seule est appliquée

**14.6 — Sécurité des données**
- Chiffrement en transit (HTTPS/TLS)
- Chiffrement au repos pour données sensibles (PII, cartes, documents)
- Hachage irréversible des mots de passe
- Tokens JWT avec expiration (courts délais)
- Rate limiting sur les endpoints sensibles (auth, paiement)

**14.7 — Audit et traçabilité**
- Logs d'audit complets : qui, quoi, quand, d'où
- Immuabilité des logs (append-only)
- Accès admin audité
- Rétention 7 ans minimum

**14.8 — Conformité et tests**
- Tests d'intégrité : double paiement impossible
- Tests de concurrence : 1000s de réservations simultanées
- Tests de récupération : crash du DB, perte de connexion
- Pénétration testing régulier
- Conformité GDPR, APDP

### Composants

| Composant | Tâche | État |
|---|---|---|
| **API** | Idempotence sur tous les endpoints critiques | À faire |
| **Database** | Transactions atomiques pour réservations | À faire |
| **Database** | Locks pessimistes sur places disponibles | À faire |
| **Payment Service** | Gestion des retries intelligents | À faire |
| **Audit Logs** | Logs immuables de chaque action | À faire |
| **Security** | Chiffrement TLS 1.3 en transit | À faire |
| **Security** | Chiffrement au repos pour PII | À faire |
| **Security** | Rate limiting (authentication, paiement) | À faire |
| **Testing** | Tests d'intégrité (doubles paiements, doubles réservations) | À faire |
| **Testing** | Tests de concurrence et résilience | À faire |
| **Monitoring** | Alertes sur anomalies de paiement | À faire |
| **Admin** | Dashboard d'audit et de sécurité | À faire |

### Dépendances
- Spécification 5 (Paiement) : prévention doubles paiements
- Spécification 8 (Réservation) : prévention doubles réservations
- Spécification 9 (Annulation) : remboursements justifiés
- Spécification 13 (Réclamations) : audit pour investigations

### Validation
- [ ] Deux paiements identiques ne peuvent pas passer deux fois
- [ ] Deux réservations ne peuvent pas être confirmées pour la même place
- [ ] Fonds en escrow ne peuvent être reversés qu'une fois
- [ ] Logs d'audit enregistrent chaque action critique
- [ ] Tests de concurrence réussissent (1000+ opérations simultanées)
- [ ] Interruptions de connexion sont gérées gracieusement

---

## Phases de mise en place

### Phase 1 : Fondations (Semaines 1-4)
**Priorité : P1 (Spécifications 1, 2, 3, 5, 6, 7, 8, 14)**

- [ ] Modèles de données : User, Trip, Reservation, Vehicle, Identity, Payment, Commission
- [ ] APIs critiques : création trajet, recherche, réservation, paiement
- [ ] Vérification d'identité : upload, stockage, approbation admin
- [ ] Paiement : intégration Mobile Money, idempotence
- [ ] Mobile : écrans de publication et recherche
- [ ] Tests : intégrité des paiements, doubles réservations
- [ ] Sécurité : chiffrement TLS, validation inputs, rate limiting

### Phase 2 : Expérience utilisateur (Semaines 5-8)
**Priorité : P2 (Spécifications 4, 9, 11, 12)**

- [ ] Évaluation : système 1-5 étoiles, commentaires, réputation
- [ ] Annulation : politique configurable, remboursements
- [ ] Notifications : in-app, push, SMS, email
- [ ] Historique : trajets, réservations, transactions
- [ ] Back-office : dashboard conducteurs/passagers
- [ ] Mobile : améliorations UX, affichage des notes

### Phase 3 : Robustesse (Semaines 9-12)
**Priorité : P3 (Spécifications 10, 13)**

- [ ] Remplacement automatique : recherche, proposition, transfert
- [ ] Réclamations : signalement, investigation admin
- [ ] Résilience : tests de concurrence, crash recovery
- [ ] Monitoring : alertes, dashboards
- [ ] Conformité : audit légaux, conservation données
- [ ] Documentation : API publique, guide d'intégration

---

## État de mise en place

| Spécification | Phase | Tâches | Progrès |
|---|---|---|---|
| 1 | 1 | 3 | 0% |
| 2 | 1 | 3 | 0% |
| 3 | 1 | 2 | 0% |
| 4 | 2 | 2 | 0% |
| 5 | 1 | 3 | 0% |
| 6 | 1 | 3 | 0% |
| 7 | 1 | 3 | 0% |
| 8 | 1 | 3 | 0% |
| 9 | 2 | 3 | 0% |
| 10 | 3 | 4 | 0% |
| 11 | 2 | 5 | 0% |
| 12 | 2 | 3 | 0% |
| 13 | 3 | 5 | 0% |
| 14 | 1 | 5 | 0% |
| **Total** | - | **52 tâches** | **0%** |

---

## Checklist de lancement du MVP

Avant le pilote en production, vérifier :

- [ ] **Spécification 1** : Commission configurable par admin
- [ ] **Spécification 2** : Vérification d'identité en place, badges visibles
- [ ] **Spécification 3** : Véhicules avec photos et vérification
- [ ] **Spécification 5** : Paiements confirmés, reversements testés
- [ ] **Spécification 6** : Trajets publiables, recherchables
- [ ] **Spécification 7** : Algorithme de correspondance validé
- [ ] **Spécification 8** : Réservations confirmées, notifications envoyées
- [ ] **Spécification 14** : Tests intégrité, double-paiement impossible
- [ ] **Conformité** : GDPR, APDP, conservation données configurée
- [ ] **Documentation** : API, guide admin, FAQ utilisateurs
- [ ] **Support** : Équipe formée, processus de support en place
- [ ] **Monitoring** : Dashboards, alertes, logs

---

## Annexe : Ressources et références

### API Endpoints clés (à développer)
- `POST /auth/register` — inscription utilisateur
- `POST /auth/verify-identity` — soumettre document
- `POST /vehicles` — créer véhicule
- `POST /trips` — publier trajet
- `GET /trips/search` — chercher trajets
- `POST /reservations` — réserver
- `POST /payments/process` — traiter paiement
- `POST /ratings` — évaluer trajet
- `POST /incidents` — signaler incident

### Bases de données
- PostgreSQL (PostGIS pour trajets géographiques)
- Schema : users, trips, reservations, payments, vehicles, identities, ratings, incidents

### Services externes
- Mobile Money API (Orange Money, MTN, Moov)
- Storage sécurisé (AWS S3, Google Cloud Storage chiffré)
- Push notifications (Firebase Cloud Messaging)
- SMS (Twilio, Vonage)
- Email (Sendgrid, Mailgun)

### Documentation supplémentaire
- `docs/design-system/DESIGN_SYSTEM.md` — système de design unique
- `docs/gestion/` — documents juridiques et financiers
- `.claude/rules/design-system.md` — règles design system
- `PLAN_MISE_EN_PLACE_TECHNIQUE.md` — architecture technique

---

**Dernière révision :** 2026-10-12  
**Responsable :** Équipe Covoiturage
