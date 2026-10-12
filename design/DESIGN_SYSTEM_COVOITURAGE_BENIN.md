# Design system — Covoiturage Bénin

**Version :** 1.0 · **Plateformes :** site web, application mobile Android/iOS, back-office web  
**Statut :** spécification de référence pour la conception et l'implémentation

## 1. Intention générale

Créer un système visuel commun à toutes les interfaces de Covoiturage Bénin : une expérience claire, contemporaine, précise et crédible, inspirée de la discipline éditoriale d'Omarchy en mode clair, de la retenue et de la mise en scène des contenus d'Orwell, et limitée au système de révélation des éléments au défilement demandé pour le modèle Elena Voss sur 21st.dev.

Le produit représente le **partage de frais d'un trajet déjà prévu par un conducteur**. Il ne doit pas reprendre le vocabulaire visuel ou textuel d'un service de taxi/VTC. Les mots privilégiés sont « trajet », « place disponible », « point de rendez-vous », « participation aux frais », « conducteur » et « passager ».

### Principes

1. **Clarté avant décoration.** Chaque écran doit avoir une action principale évidente.
2. **Grille stricte, rythme éditorial.** Les alignements, marges et espacements créent la personnalité davantage que les effets visuels.
3. **Mode clair comme référence.** Le fond est clair, le contraste typographique marqué et les surfaces distinctes sans ombres lourdes.
4. **Confiance visible.** Vérification, évaluations, règles de participation, rendez-vous et outils de sécurité doivent être compréhensibles sans ouvrir de menus secondaires.
5. **Contexte local réel.** Les photographies, noms de lieux et exemples doivent représenter Porto-Novo, Cotonou et les habitudes locales de déplacement sans clichés génériques sur l'Afrique.
6. **Un système partagé, deux implémentations natives.** Les tokens et les règles sont communs ; les composants web et React Native sont adaptés séparément aux conventions de chaque plateforme.
7. **Mouvement limité.** Les animations au scroll sont réservées aux pages éditoriales du site. Les écrans transactionnels restent stables et prévisibles.

## 2. Références et périmètre de reprise

### Omarchy — structure et hiérarchie

À reprendre : la grille rigoureuse, les contrastes francs, la densité maîtrisée, le langage visuel utilitaire et le couple typographique sans-serif/monospace. La traduction doit rester adaptée à une plateforme grand public : la monospace sert les métadonnées, les petits libellés et les données compactes ; les textes de lecture de l'application restent en sans-serif pour faciliter la lecture prolongée.

À ne pas reprendre littéralement : les conventions d'un système d'exploitation, les couleurs de thème associées à Omarchy, l'esthétique terminal ou des motifs propres à la marque.

Référence : https://omarchy.org/

### Orwell — retenue et mise en scène du discours

À reprendre : grands titres, sections éditoriales bien séparées, compositions asymétriques mais alignées, images de grande qualité, présentation concise des preuves de crédibilité et transitions naturelles entre sections. Les rubriques et chiffres doivent soutenir une histoire claire plutôt que former une accumulation de cartes décoratives.

À ne pas reprendre : les contenus, les images, les signes de marque ou le langage propre au secteur de la construction.

Référence : https://www.orwell.au/

### Elena Voss / 21st.dev — uniquement le système de scroll

Périmètre autorisé : déroulement fluide de la page et révélations progressives au défilement, avec une entrée discrète des titres, textes et visuels. La fiche disponible décrit un portfolio minimal, à typographie marquée et au déroulement fluide ; son aperçu ne fournit pas assez d'éléments lisibles pour affirmer une correspondance exacte avec une bibliothèque d'animation ou avec des valeurs techniques précises. Les valeurs ci-dessous sont donc les règles d'implémentation proposées pour reproduire cette intention sans inventer une dépendance à la source.

Référence : https://21st.dev/@hyperiux/templates/elena-voss-portfolio-template

## 3. Langage visuel

**Mots-clés :** éditorial, précis, lumineux, urbain, humain, fonctionnel, rassurant.

Le caractère distinctif vient de la typographie, de la composition et de vraies images locales. Ne pas employer de dégradés décoratifs, d'effets verre/flou, de blobs, de néons, de cartes surélevées à répétition ni d'illustrations 3D comme motif systématique.

### Photographie

- Privilégier des scènes réelles de trajets, de points de rendez-vous, de véhicules et de vie urbaine, avec lumière naturelle et cadrages cohérents.
- Montrer une diversité crédible de personnes et de situations sans exotisation, costumes artificiels ou symboles nationaux ajoutés comme décoration.
- Éviter les images de taxis/VTC qui suggèrent une course à la demande.
- Employer une direction photo stable : lumière naturelle, contraste modéré, couleurs de peau fidèles, arrière-plans non surchargés.
- Les visuels marketing peuvent être larges et éditoriaux ; dans l'application, une photo de profil ou de véhicule doit rester utile et lisible avant d'être esthétique.

### Iconographie

Utiliser un seul jeu d'icônes cohérent, de préférence des icônes en contour simple, avec une épaisseur régulière (environ 1.75–2 px sur le web, adaptée à l'échelle native sur mobile). Ne pas mélanger emojis, icônes 3D, pictogrammes remplis et contours dans la même interface. Une icône seule ne remplace pas un libellé pour une action importante.

## 4. Couleurs et tokens sémantiques

La palette ci-dessous est la proposition de base. Elle doit être définie dans un seul package et consommée par le site, l'application et le back-office. Les composants référencent les rôles sémantiques, jamais directement une couleur de marque.

| Token | Valeur | Usage |
|---|---|---|
| `canvas` | `#F7F7F4` | Fond général du site et des vues principales |
| `surface` | `#FFFFFF` | Formulaires, panneaux, cartes utiles |
| `surface-subtle` | `#F0F1ED` | Sections secondaires, champs inactifs, zones de regroupement |
| `surface-inverse` | `#17202E` | Bandeau exceptionnel ou pied de page sombre |
| `text-primary` | `#171B22` | Titres et texte principal |
| `text-secondary` | `#596170` | Texte explicatif et informations secondaires |
| `text-tertiary` | `#747D8A` | Métadonnées discrètes, jamais pour du texte critique petit |
| `border-subtle` | `#E4E6E8` | Séparation par défaut |
| `border-strong` | `#C8CDD4` | Champs et séparations nécessitant plus de présence |
| `brand-primary` | `#244EDB` | Action primaire, liens d'action et sélection active |
| `brand-primary-hover` | `#1E40B8` | Survol web et état pressé si adapté |
| `brand-primary-soft` | `#EAF0FF` | Surface sélectionnée, repères de carte et focus léger |
| `accent-warm` | `#C65A2E` | Accent éditorial ou signal secondaire peu fréquent |
| `success` | `#216B50` | Validation et état confirmé |
| `success-soft` | `#E9F6F0` | Fond d'état confirmé |
| `warning` | `#885500` | Attention, document bientôt expiré |
| `warning-soft` | `#FFF3D6` | Fond d'avertissement |
| `danger` | `#B4232B` | Erreur, blocage et action destructive |
| `danger-soft` | `#FFF0F0` | Fond d'erreur ou d'alerte |
| `focus-ring` | `#244EDB` | Indicateur de focus visible |
| `overlay` | `rgba(23, 27, 34, 0.44)` | Masque derrière une boîte de dialogue |

### Règles d'utilisation

- Le bleu est la couleur d'action, pas une couleur de remplissage pour toutes les cartes.
- L'accent chaud est limité à des détails de communication ou un accent de marque ; il ne sert pas à encoder un statut critique.
- Les états ne reposent jamais sur la seule couleur : ajouter un libellé, une icône ou une description.
- Pas de dégradé pour différencier les sections. Utiliser la couleur de surface, l'espacement, la typographie et l'image.
- La couleur d'un état métier (validé, en attente, expiré) ne doit jamais être confondue avec la couleur principale de la marque.
- Tout nouveau token doit être nommé par son rôle (`text-secondary`), pas par sa teinte (`blue-600`).

## 5. Typographie

### Familles

- **Geist Sans** — titres, textes de lecture, champs, boutons et interface principale. Elle porte la clarté et assure une bonne lecture sur mobile.
- **JetBrains Mono** — étiquettes courtes, métadonnées, horaires, codes de référence, identifiants de trajet, petits éléments de données et détails techniques du back-office.

La combinaison reprend le contraste entre sans-serif et monospace associé à Omarchy, sans imposer une monospace aux longs textes d'une application destinée au grand public.

### Échelle web

| Style | Taille / interligne | Graisse | Usage |
|---|---:|---:|---|
| `display-xl` | 64 / 0.98 | 600 | Hero marketing large, écran ≥ 1200 px |
| `display-lg` | 52 / 1.02 | 600 | Hero tablette ou sections fortes |
| `h1` | 40 / 1.08 | 600 | Titre de page |
| `h2` | 32 / 1.14 | 600 | Titre de section |
| `h3` | 24 / 1.2 | 600 | Titre de bloc |
| `h4` | 20 / 1.25 | 600 | Titre de carte ou panneau |
| `body-lg` | 18 / 1.55 | 400 | Introduction, texte éditorial |
| `body` | 16 / 1.5 | 400 | Texte principal |
| `body-sm` | 14 / 1.45 | 400 | Description secondaire |
| `label` | 13 / 1.35 | 500 | Libellés de champ |
| `meta` | 12 / 1.4 | 500 | Métadonnées et micro-labels |
| `mono-sm` | 12 / 1.4 | 500 | Heure, identifiant, information dense |

### Échelle mobile

- Titre d'écran : 28/34 px, graisse 600.
- Titre de section : 22/28 px, graisse 600.
- Titre de composant : 18/24 px, graisse 600.
- Texte courant : 16/24 px, graisse 400.
- Texte secondaire : 14/20 px, graisse 400.
- Libellé de champ : 14/20 px, graisse 500.
- Micro-métadonnées : 12/16 px, éviter sous 12 px pour une information nécessaire.

### Règles éditoriales

- Les titres marketing peuvent être grands et parfois sur plusieurs lignes ; éviter les lignes trop longues.
- Les pages applicatives utilisent une hiérarchie plus compacte et des titres explicites.
- Ne pas utiliser de capitales sur des paragraphes entiers. La monospace en petites capitales est réservée aux catégories et repères éditoriaux.
- Ne pas utiliser plus de trois niveaux typographiques simultanément dans un même composant.
- Les montants, horaires et places disponibles doivent rester visuellement faciles à comparer.

## 6. Grille, espacement et géométrie

### Grille web

- Unité de base : **4 px**.
- Largeur de contenu maximale : **1200 px** pour les pages éditoriales, jusqu'à **1360 px** pour les interfaces de recherche/cartographie.
- Grille : 12 colonnes sur grand écran, 8 colonnes sur tablette, 4 colonnes sur mobile.
- Marge latérale : 64 px sur grand écran, 32 px sur tablette, 20 px sur mobile (minimum 16 px sur écran étroit).
- Gouttière : 24 px sur grand écran, 20 px sur tablette, 16 px sur mobile.
- Texte courant : largeur idéale de 55 à 75 caractères par ligne.

### Échelle d'espacement

`space-1: 4px` · `space-2: 8px` · `space-3: 12px` · `space-4: 16px` · `space-5: 20px` · `space-6: 24px` · `space-8: 32px` · `space-10: 40px` · `space-12: 48px` · `space-16: 64px` · `space-20: 80px` · `space-24: 96px` · `space-32: 128px`.

### Espacements de section

- Site marketing : 96–128 px entre sections sur grand écran, 64–80 px sur mobile.
- Pages produits : 48–72 px entre groupes d'information sur grand écran, 32–48 px sur mobile.
- Formulaires : 20–24 px entre groupes, 12–16 px entre un champ et le suivant.
- Dans une carte : 20–24 px sur web, 16–20 px sur mobile.

### Rayons et bordures

La base reste relativement carrée : le rythme provient d'abord de la grille. Les arrondis sont fonctionnels, pas décoratifs.

| Token | Valeur | Usage |
|---|---:|---|
| `radius-xs` | 4 px | Petites étiquettes rectangulaires |
| `radius-sm` | 8 px | Champs, boutons, cartes simples |
| `radius-md` | 12 px | Panneaux et cartes de trajet |
| `radius-lg` | 16 px | Bottom sheets et panneaux mobiles |
| `radius-pill` | 999 px | Chips de filtre ou indicateurs très courts |
| `border-width` | 1 px | Bordure par défaut |
| `border-width-strong` | 1.5 px | Focus ou séparation importante |

Ne pas mettre toutes les cartes en pilule. Ne pas ajouter une ombre à chaque surface. La séparation par la couleur ou par une bordure fine est préférée.

### Ombres

- `shadow-none` : choix par défaut.
- `shadow-popover` : `0 8px 24px rgba(23, 27, 34, 0.10)` pour menus, sélecteurs et popovers uniquement.
- `shadow-sheet` : `0 -8px 28px rgba(23, 27, 34, 0.12)` pour les panneaux mobiles superposés à une carte.

## 7. Responsive et comportement de mise en page

### Breakpoints web

- `sm`: 640 px
- `md`: 768 px
- `lg`: 1024 px
- `xl`: 1280 px
- `2xl`: 1440 px

Le contenu doit s'adapter à la largeur réelle plutôt que simplement réduire sa taille. Les formulaires de recherche passent de plusieurs colonnes à une colonne sans réordonner les champs dans un ordre surprenant.

### Site marketing

- Navigation légère, logo à gauche, entrées prioritaires au centre ou à droite, action principale clairement visible.
- Hero éditorial composé d'un grand titre, d'un texte court, de deux actions maximum et d'un visuel fort ou d'une démonstration de recherche.
- Alterner sections de texte, preuves de crédibilité, étapes de fonctionnement et visuels ; éviter une suite de cartes identiques.
- Limiter chaque section à une idée principale.
- Le pied de page doit contenir les accès à l'aide, à la sécurité, aux conditions et à la confidentialité.

### Application mobile

- Largeur pensée en priorité pour des écrans étroits et un usage à une main.
- La navigation principale ne dépasse pas cinq destinations.
- Utiliser une barre de navigation basse si elle améliore les parcours fréquents ; l'état actif est toujours explicite.
- Les actions primaires restent dans une zone tactile confortable : cible conseillée 48 × 48 dp au minimum ; viser 44 × 44 pt au minimum sur iOS lorsqu'adapté.
- Sur les écrans cartographiques, privilégier une carte immersive avec panneau rétractable, plutôt qu'une longue page de cartes flottantes.
- Les formulaires longs sont divisés en étapes claires et conservent les données déjà saisies.

### Back-office

L'admin partage couleurs, typographie, champs, statuts, boutons et règles de focus avec le produit, mais peut utiliser davantage de densité pour les tableaux, filtres et outils de modération. Les actions destructrices doivent être séparées des actions courantes.

## 8. Composants de référence

### Boutons

Variantes : `primary`, `secondary`, `tertiary`, `destructive`, `icon-only`.

- Hauteurs web : 44 px pour une action standard, 48 px pour l'action principale d'une réservation.
- Hauteurs mobiles : 48–52 dp selon le contexte.
- Texte bref, verbe d'action en premier : « Rechercher un trajet », « Réserver une place », « Publier un trajet ».
- État de chargement : conserver la largeur du bouton ; ne pas modifier soudainement l'alignement.
- Désactivé : couleur et contraste distinguables, avec une explication à proximité quand la cause n'est pas évidente.

### Champs et formulaires

Variantes : texte, téléphone, OTP, date/heure, choix, nombre de places, recherche de lieu, commentaire, pièce justificative.

Chaque champ comprend un label visible, une valeur, un état de focus et, si nécessaire, une aide ou une erreur. Le placeholder ne remplace jamais le label.

- Téléphone : afficher le préfixe `+229` explicitement.
- OTP : proposer la saisie du code en un minimum de manipulations et une possibilité de renvoi clairement temporisée.
- Erreur : message précis sous le champ, sans effacer les autres valeurs.
- Document expirant : afficher la date d'expiration, le statut et l'action attendue.

### Carte de trajet

Structure recommandée :

1. Origine et destination clairement alignées.
2. Date, heure et durée estimée.
3. Contribution par place, places disponibles et caractère ponctuel/récurrent.
4. Conducteur, note et statut de vérification.
5. Point de rendez-vous quand il existe.
6. Action primaire : voir le trajet ou réserver une place.

La contribution aux frais ne doit pas être présentée comme un tarif de taxi. Les frais, la capacité et les conditions doivent être explicites avant confirmation.

### Profil de conducteur

Photo, nom affiché, statut de vérification, note, nombre de trajets/évaluations s'ils sont disponibles, véhicule, places proposées et signaux de fiabilité. Ne jamais présenter une vérification comme une garantie absolue de sécurité.

### Badges et statuts

États standardisés : `verified`, `pending`, `expired`, `cancelled`, `confirmed`, `full`, `reported`, `blocked`. Chaque badge comporte un libellé textuel. Les couleurs sont issues des tokens sémantiques.

### Modales, drawers et bottom sheets

- Confirmer avant annulation, blocage, signalement ou action irréversible.
- Présenter l'action principale et l'option de sortie sans ambiguïté.
- Sur carte mobile, utiliser un panneau glissant pour les détails de trajet, mais pas de gestes indispensables sans alternative visible.
- L'appui sur Retour doit fermer le panneau avant de quitter l'écran, sauf état bloquant explicite.

### États vides, chargement et erreur

Chaque écran métier doit prévoir : chargement, résultat, aucun résultat, erreur réseau, permission refusée, indisponibilité du service tiers et action de récupération. Les squelettes sont sobres ; ne pas faire clignoter plusieurs blocs.

## 9. Cartographie Google Maps

La carte est une fonctionnalité centrale et doit se comporter comme une surface fonctionnelle, pas comme un arrière-plan décoratif.

### Présentation visuelle

- Choisir un style Google Maps clair et désaturé afin que les marqueurs et le trajet ressortent.
- Garder suffisamment visibles les routes, quartiers et repères locaux utiles. Ne pas masquer la géographie au profit de l'identité de marque.
- Marqueur d'origine : point de départ distinct ; destination : marqueur visuellement différent ; points de rendez-vous : marqueurs numérotés ou pictogrammes clairement différenciés.
- Trajet prévu : trait bleu primaire lisible. Si un segment est approximatif ou indisponible, ne pas le présenter comme une route exacte.
- Les résultats peuvent être synchronisés avec une liste : sélectionner un trajet dans la liste met en évidence son trajet sur la carte, et sélectionner un marqueur identifie le résultat correspondant.
- Garder une liste accessible si le réseau ou le rendu de la carte échoue.
- Toujours afficher les informations essentielles en texte en plus de la carte : lieux, heure, prix de participation, places disponibles et nom du conducteur.

### Expérience de recherche

- Recherche départ/arrivée avec suggestions de lieux et possibilité de saisir un repère connu.
- L'utilisateur doit pouvoir corriger manuellement les deux points ; ne pas imposer sa position GPS.
- Demander l'autorisation de localisation uniquement au moment où elle est utile, et expliquer pourquoi.
- Proposer d'abord le trajet et les horaires, puis les détails secondaires.
- Le score de matching doit être explicable par des critères compréhensibles : proximité des lieux, compatibilité de l'horaire, détour estimé, places disponibles et préférences déclarées. Ne pas exposer une note opaque comme unique justification.
- Éviter de recalculer des routes à chaque petit mouvement de carte ; regrouper les requêtes et gérer le cache côté serveur lorsque cela est approprié.

### Répartition technique conseillée

- **Site web Next.js :** Google Maps JavaScript API pour l'affichage et l'interaction avec la carte ; API Places/Geocoding uniquement pour les fonctions réellement nécessaires ; Routes API côté serveur ou selon l'architecture retenue pour les calculs d'itinéraire.
- **Application Expo :** `react-native-maps` avec le fournisseur Google lorsqu'il est requis, en configurant séparément les clés Android et iOS. Vérifier les versions compatibles avec la version Expo réellement utilisée avant l'intégration.
- **API NestJS :** centraliser les règles de matching, les décisions métier, la validation des lieux, les quotas et les éventuelles requêtes Google sensibles. La géométrie PostGIS et les données du produit restent sous le contrôle de l'API ; Google n'est pas la source métier des réservations.
- **Clés :** séparer les clés web, Android et iOS ; restreindre chaque clé aux applications, domaines et APIs utiles ; ne jamais publier une clé serveur privilégiée dans le client ; configurer quotas, alertes et limites de dépense dans Google Cloud.
- **Résilience :** erreurs d'API, absence de réseau ou permission refusée doivent laisser une expérience textuelle utile.

Documentation de configuration Expo : https://docs.expo.dev/versions/latest/sdk/map-view/  
Documentation de sécurisation des clés Maps JavaScript : https://developers.google.com/maps/documentation/javascript/get-api-key

## 10. Système d'animation et de scroll

Le modèle Elena Voss est utilisé ici uniquement comme référence de rythme au défilement. Aucune animation spectaculaire ou dépendance dédiée n'est requise.

### Mouvement autorisé sur le site marketing

**Révélation standard :** opacité `0 → 1` et translation verticale `16–20 px → 0`, durée `480–600 ms`, courbe `cubic-bezier(0.22, 1, 0.36, 1)`. Déclenchement lorsque 12–18 % environ de l'élément entre dans la zone visible. Une seule lecture par élément, sauf besoin éditorial démontré.

**Stagger d'un groupe :** les éléments d'un même groupe apparaissent avec un décalage de 50–80 ms, limité à 4 ou 5 éléments. Ne pas séquencer toute une longue liste.

**Images :** apparition en fondu, éventuellement accompagnée d'un très léger déplacement. Pas de parallaxe marquée, de zoom continu, de défilement horizontal imposé, de scroll-jacking ni d'élément qui reste verrouillé à l'écran pendant plusieurs sections.

**Navigation par ancres :** défilement doux uniquement lorsque la préférence système autorise le mouvement. Les en-têtes fixes doivent tenir compte des ancres pour que le titre ne soit pas caché.

### Mouvement interdit

- Animations décoratives concurrentes dans chaque section.
- Curseur personnalisé, suivi de souris, particules, mouvements permanents ou effets de profondeur superflus.
- Parallaxe forte ou animation au scroll qui déplace la carte de façon trompeuse.
- Révélation d'informations critiques uniquement après animation.
- Animation au scroll sur les écrans de réservation, d'OTP, de paiement/participation, de sécurité ou d'administration.

### Implémentation recommandée

Utiliser `IntersectionObserver` et des classes CSS pour l'entrée au scroll, afin d'éviter l'ajout d'une bibliothèque d'animation uniquement pour cet effet. Les contenus restent visibles si JavaScript ne s'exécute pas. Ajouter une prise en charge de `prefers-reduced-motion` : les éléments deviennent visibles immédiatement et le déplacement est supprimé.

```css
.reveal-on-scroll {
  opacity: 0;
  transform: translateY(18px);
  transition:
    opacity 560ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 560ms cubic-bezier(0.22, 1, 0.36, 1);
}

.reveal-on-scroll.is-visible {
  opacity: 1;
  transform: translateY(0);
}

@media (prefers-reduced-motion: reduce) {
  html:focus-within { scroll-behavior: auto; }
  .reveal-on-scroll,
  .reveal-on-scroll.is-visible {
    opacity: 1;
    transform: none;
    transition: none;
  }
}
```

Il faut que les éléments restent accessibles sans mouvement. Les transitions de focus, d'état pressé et de chargement peuvent être courtes et fonctionnelles, mais elles ne doivent pas devenir un second langage d'animation.

Référence d'accessibilité : https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html

## 11. Parcours UX prioritaires

### Site public

1. **Accueil** — proposition claire, recherche de trajet immédiatement visible, lien vers le fonctionnement, lien pour conducteurs et signaux de confiance.
2. **Trouver un trajet** — départ, arrivée, date, heure et places ; résultats en liste et carte synchronisées.
3. **Détail du trajet** — itinéraire, points de rendez-vous, contribution, conducteur, véhicule, places libres, règles et conditions.
4. **Publier un trajet** — conducteur, origine/destination, horaire, récurrence, places, contribution aux frais, point de rendez-vous.
5. **Fonctionnement et confiance** — vérification, évaluations, règles de partage des frais, signalement et urgence.
6. **FAQ / aide / mentions légales / confidentialité** — facilement accessibles depuis le pied de page.

### Application mobile

Navigation indicative : **Trajets**, **Mes réservations**, **Publier**, **Messages**, **Profil**. Le placement peut évoluer selon les tests, mais les actions fréquentes doivent rester immédiatement accessibles.

Écrans essentiels : connexion téléphone + OTP ; recherche ; résultats ; détail ; réservation ; état de la réservation ; publication ; documents conducteur ; chat ; évaluations ; signalement ; blocage ; partage du trajet ; urgence ; paramètres et notifications.

### Back-office

Tableaux et outils pour : vérification des profils et véhicules, gestion des documents expirés, modération, signalements, audit, réservations et statistiques. Prioriser la clarté des statuts et l'historique des décisions. Les écrans à risque doivent exiger confirmation et laisser une trace d'audit.

## 12. Accessibilité, sécurité et réalités réseau

- Contraste lisible pour les textes, commandes et états ; tester les combinaisons finales des tokens.
- Focus clavier visible sur le web ; navigation logique ; labels accessibles ; boutons avec nom explicite.
- Ne pas transmettre l'information uniquement par couleur, position sur carte ou mouvement.
- Respecter la préférence de réduction des animations ; pas de mouvement non essentiel sur les pages métier.
- Prévoir faible débit : images responsives, chargement différé des médias non critiques, carte initialisée uniquement quand elle est utile, états hors ligne compréhensibles.
- Ne pas bloquer l'accès à des informations essentielles uniquement parce que la localisation est refusée.
- Pour une action d'urgence, privilégier une présentation stable, un libellé explicite et une confirmation adaptée à l'action ; ne jamais dissimuler cette fonction derrière un geste peu découvrable.
- Les numéros d'urgence, règles de participation aux frais et seuils anti-abus sont des contenus métier configurables et validés séparément, pas des constantes visuelles.

## 13. Architecture du design system dans le monorepo

Les composants DOM et React Native ne doivent pas être artificiellement fusionnés. Ils partagent les tokens, les règles, les noms et les contrats d'état, mais conservent des implémentations adaptées.

```text
packages/
  design-tokens/       # couleurs, typographie, espace, rayons, ombres, motion
  ui-web/              # composants React DOM accessibles
  ui-mobile/           # composants React Native / Expo
  types/               # types et contrats partagés existants
  api-client/          # client et types OpenAPI si déjà prévu
apps/
  web/                 # site public Next.js recommandé si aucun site distinct n'existe
  admin/               # back-office Next.js existant
  mobile/              # Expo Router
  api/                 # NestJS
```

Ne pas déplacer ou remplacer les applications existantes simplement pour suivre cet exemple. Ajouter `apps/web` seulement si le site public n'a pas encore de place dédiée ; sinon organiser ses routes au sein de l'application web existante en séparant nettement les parcours publics et administratifs.

### Responsabilités de chaque package

- `design-tokens` : seules les valeurs fondamentales et les fonctions de résolution de thème, sans dépendance DOM.
- `ui-web` : boutons, champs, badges, panneaux, tableaux et composants de carte web.
- `ui-mobile` : boutons, champs, feuilles de contenu, navigation, notifications et wrappers de carte natifs.
- `apps/admin` : réutilise les composants web mais autorise une densité d'information supérieure pour les tables métier.
- `apps/mobile` : utilise React Native/Expo et le même contrat de couleurs, de tailles et de statuts.

Vérifier l'alignement des versions Expo, React Native, React et TypeScript déjà déclarées dans le projet avant d'ajouter ou de mettre à jour une dépendance. Le design system ne doit pas déclencher une mise à niveau de stack non nécessaire.

## 14. Exemple de tokens TypeScript

Exemple à centraliser dans `packages/design-tokens/src/tokens.ts` :

```ts
export const colors = {
  canvas: '#F7F7F4',
  surface: '#FFFFFF',
  surfaceSubtle: '#F0F1ED',
  surfaceInverse: '#17202E',
  textPrimary: '#171B22',
  textSecondary: '#596170',
  textTertiary: '#747D8A',
  borderSubtle: '#E4E6E8',
  borderStrong: '#C8CDD4',
  brandPrimary: '#244EDB',
  brandPrimaryHover: '#1E40B8',
  brandPrimarySoft: '#EAF0FF',
  accentWarm: '#C65A2E',
  success: '#216B50',
  successSoft: '#E9F6F0',
  warning: '#885500',
  warningSoft: '#FFF3D6',
  danger: '#B4232B',
  dangerSoft: '#FFF0F0',
  focusRing: '#244EDB',
} as const;

export const spacing = {
  1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24,
  8: 32, 10: 40, 12: 48, 16: 64, 20: 80,
  24: 96, 32: 128,
} as const;

export const radii = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const motion = {
  revealDurationMs: 560,
  revealDistancePx: 18,
  revealEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  staggerMs: 64,
} as const;
```

Pour le web, exposer les mêmes valeurs en variables CSS depuis le package de tokens. Sur React Native, consommer les valeurs numériques dans `StyleSheet` et garder les mêmes noms sémantiques. Ne pas copier les couleurs dans chaque application.

## 15. Definition of Done

Le design system est considéré comme correctement appliqué si :

- le site, le mobile et le back-office utilisent les mêmes tokens sémantiques ;
- le mode clair est cohérent, sans variantes visuelles contradictoires par écran ;
- les titres, champs, boutons, cartes de trajets, statuts et espaces suivent l'échelle définie ;
- les trajets sont toujours identifiables comme des trajets partagés et non des courses VTC ;
- les cartes restent lisibles et disposent d'un équivalent textuel en cas d'échec du service ;
- les états vides, erreurs, chargements, expirations et permissions refusées sont conçus ;
- les animations de scroll sont cantonnées au site éditorial, sont discrètes et respectent `prefers-reduced-motion` ;
- les interfaces peuvent être parcourues au clavier sur le web et disposent de labels accessibles ;
- les clés Google Maps sont séparées et restreintes par plateforme et par API ;
- les fonctions d'urgence, de partage de trajet, de signalement et de blocage sont immédiatement identifiables ;
- les tests visuels sont réalisés au minimum sur un petit mobile, un grand mobile, une tablette et un écran desktop ;
- aucune nouvelle dépendance d'animation ou de composants n'est ajoutée sans besoin démontré.

## 16. Références techniques

- Omarchy : https://omarchy.org/
- Orwell : https://www.orwell.au/
- Elena Voss Portfolio Template : https://21st.dev/@hyperiux/templates/elena-voss-portfolio-template
- Expo `react-native-maps` : https://docs.expo.dev/versions/latest/sdk/map-view/
- Google Maps JavaScript API et restrictions de clés : https://developers.google.com/maps/documentation/javascript/get-api-key
- W3C — réduire les animations avec `prefers-reduced-motion` : https://www.w3.org/WAI/WCAG22/Techniques/css/C39.html
