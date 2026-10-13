# PROMPT 02 — Site public responsive (à coller après validation du mobile)

> Construis le site public de Covoiturage Bénin en trois largeurs : **1440** (bureau), **768** (tablette), **390** (mobile). Vouvoiement. Mode clair. Réutilise les composants et variables existants. Un cadre par page et par largeur : `W01 – Accueil / 1440`, etc.

## Intention

Un site **sobre et éditorial** (références : Omarchy clair, Orwell) qui explique le principe, rassure sans exagérer et mène vers le téléchargement de l'application ou la recherche d'un trajet. Pas de page marketing générique : une grille rigoureuse, de grands titres Geist, du texte JetBrains Mono, des filets de 1 px, des angles carrés, de la couleur seulement pour l'action.

## Pages

| Page | Contenu |
|---|---|
| **W01 Accueil** | 1. En-tête (logo, Comment ça marche, Conducteurs, Sécurité, Aide, bouton « Télécharger l'application »). 2. **Héros** : titre affirmatif (« Partagez le trajet que vous faites déjà. »), phrase d'appui, **formulaire de recherche** (Départ, Destination, Date, Places) menant à W02, mention « Pilote : Porto-Novo ↔ Cotonou ». 3. **Ligne de preuves** chiffrées *de démonstration*, étiquetées. 4. **Comment ça marche** en 3 étapes. 5. **Pour les passagers / pour les conducteurs** en deux colonnes. 6. **Participation aux frais** : explication du montant recommandé, du plafond, du règlement direct. 7. **Sécurité et vérification** : ce que nous faisons, ce que nous ne promettons pas. 8. **Trajets du moment** (3 cartes de démonstration). 9. **Questions fréquentes**. 10. **Appel final** (télécharger). 11. Pied de page sombre (`surface-inverse`) : liens légaux, contact, mention « Version pilote ». |
| **W02 Résultats de recherche** | Formulaire en haut, filtres à gauche (1440) ou en feuille (mobile), liste de cartes de trajet, bascule Liste/Carte, panneau de carte à droite. Réserver renvoie vers la connexion (« Connectez-vous pour réserver ») puis l'application. Largeur 1360. |
| **W03 Détail d'un trajet** | Même contenu que M14 en version large ; réservation en colonne latérale fixe ; CTA « Réserver dans l'application ». |
| **W04 Comment ça marche** | Parcours passager et conducteur en séquences illustrées par des cadres d'interface simplifiés (pas d'illustrations décoratives). |
| **W05 Devenir conducteur** | Conditions (permis, assurance, véhicule), vérification en 4 étapes, durée indicative « à confirmer », charte (extrait + lien), engagement sur la participation aux frais (pas de revenu d'activité). |
| **W06 Sécurité** | Mesures : vérification humaine, partage de trajet, signalement, blocage, alerte d'urgence. **Encadré honnête** : l'équipe ne peut pas intervenir sur place, appelez les secours. |
| **W07 Aide** | FAQ en accordéons, recherche, contact. |
| **W08 Textes légaux** | Conditions, confidentialité, charte : gabarit de lecture (Geist 17/28, 720 px, sommaire collant à gauche), version, date, bandeau « Version provisoire ». |
| **W09 Télécharger** | Boutons Android / iOS (maquettes), QR de démonstration. |
| **W10 Contact** | Formulaire, délais indicatifs, mention de traitement des données. |
| **W11 Erreur 404 et maintenance** | Courts, utiles, avec retour. |

## Composition

- Conteneur 1280 (1200 éditorial, 1360 recherche), 12 colonnes, marges latérales 64 px (1440), 32 px (768), 16 px (390).
- Rythme vertical entre sections : 96 à 128 px (bureau), 64 px (mobile). Alterner `bg` et `bg-subtle` ; séparer par filets 1 px.
- Titres : H1 fluide 40 → 64 px, interligne 1,12. Une idée par section, un titre, un paragraphe de 60 à 72 caractères de large.
- Aucune ombre, aucun dégradé, aucun arrière-plan décoratif. Photographies : espaces réservés neutres étiquetés « Photographie à venir » (ne pas simuler de portraits réels).
- Navigation mobile : bouton menu qui ouvre un panneau plein écran avec cible 48 px.

## Mouvement (seul endroit où il est autorisé)

Appliquer le **Reveal** (480 ms, 18 px, 18 % de visibilité, une seule fois, cascade 55 ms plafonnée à 280 ms) aux sections éditoriales de W01, W04, W05, W06. Pas sur : formulaire de recherche, résultats (W02), détail (W03), textes légaux (W08), contact (W10). Respecter `prefers-reduced-motion`. En-tête fixe sans effet de verre.

## Contrôle

Contrastes AA, ordre de tabulation logique, un seul H1 par page, libellés de champs visibles, liens soulignés dans le texte, alternatives textuelles aux marqueurs de la carte. Liste de contrôle du prompt maître à la fin.
