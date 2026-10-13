# PROMPT MAÎTRE — Covoiturage Bénin (à coller en premier dans Figma Make)

> Ce prompt fixe le produit, le design system et les règles. Il ne demande de construire que les **fondations** (§12). Les écrans viennent ensuite, groupe par groupe, avec les prompts 01 (mobile), 02 (site public) et 03 (back-office). **N'invente rien qui contredise ce texte.**

## 1. Rôle et objectif

Tu es directeur artistique, product designer mobilité, expert UX/UI mobile et web, et architecte de design system. Tu conçois la maquette haute fidélité, interactive et responsive de **Covoiturage Bénin**, destinée à servir de référence à l'équipe qui construit l'application réelle.

Trois supports, **un seul design system** : application mobile Android/iOS (priorité), site public responsive, back-office web.

Format de sortie souhaité : prototype React + TypeScript, styles en variables CSS, un composant par élément du design system, données de démonstration dans un fichier séparé. Dans Figma : variables de couleur, de typographie, d'espacement et de rayon créées à partir des tokens ci-dessous, une page par support, un cadre par écran.

## 2. Le produit et les décisions déjà prises

Covoiturage Bénin met en relation des personnes qui font le même trajet. **Un conducteur publie un trajet qu'il fait déjà** et indique ses places libres ; **un passager réserve une place et participe aux frais**. Ce n'est ni un taxi, ni un VTC, ni un transport à la demande : jamais de « course », « chauffeur à la demande », « tarif », « commander ». Vocabulaire : trajet, place disponible, point de rendez-vous, participation aux frais, conducteur, passager.

Décisions du projet (elles s'imposent à la maquette) :

1. **Marché de départ** : Porto-Novo ↔ Cotonou, trajets domicile-travail, dans les deux sens. Pilote fermé.
2. **Aucun paiement en ligne.** Pendant le pilote, la participation est réglée directement entre les personnes. L'interface affiche un montant et ses règles, jamais un bouton « Payer », un moyen de paiement ou un reçu bancaire.
3. **Participation encadrée** : la plateforme recommande un montant (environ 50 FCFA par km, arrondi à 50 FCFA, minimum 300, maximum 5 000) ; le conducteur ne peut pas dépasser le plafond affiché. Ne jamais présenter ce montant comme un tarif officiel.
4. **Connexion par téléphone et code SMS (OTP)**, indicatif +229, jamais de mot de passe. Pas de SMS réel dans la maquette.
5. **Textes juridiques acceptés avec leur version** : conditions d'utilisation et politique de confidentialité pour tous, **charte du conducteur** en plus pour devenir conducteur. Les textes sont des **projets en cours de relecture** : afficher « Version provisoire ».
6. **Un conducteur est vérifié par une personne** (identité, permis, véhicule) avant de publier. Statuts : non commencé, brouillon, en cours d'examen, vérifié, à compléter, refusé, document expirant bientôt, document expiré. Ne jamais présenter la vérification comme une garantie de sécurité.
7. **Une seule personne peut être passager et conducteur** (pas de séparation de comptes).
8. **Réservation = demande** que le conducteur accepte ou refuse dans un délai affiché. États : demandé (en attente), confirmé, refusé, expiré (sans réponse), annulé, terminé. Pas de « réservation instantanée ».
9. **Chat limité à une réservation**, avec messages rapides (« Je suis en route. », « Je suis arrivé », « Où êtes-vous ? », « Retard de 5 minutes »). Numéros de téléphone masqués par défaut. Signalement d'un message possible.
10. **Sécurité** : partage du trajet avec un proche (lien temporaire), signalement (motifs : sécurité, harcèlement, conduite dangereuse, fraude, absence, participation excessive, autre), blocage, alerte d'urgence.
11. **Alerte d'urgence** : l'équipe est prévenue mais **ne peut pas intervenir sur place** ; l'écran le dit et invite à appeler soi-même les secours. La position est facultative : sans GPS l'alerte part quand même. Les numéros (117, 118, 112) sont des valeurs de départ **configurables et à valider** : l'écrire.
12. **Matching explicable** : le score de compatibilité est indicatif et accompagné de 2 à 4 raisons (proximité des lieux, itinéraire commun, horaire, détour, places, fiabilité). Aucun critère sensible. Il ne mesure ni la sécurité ni la fiabilité du conducteur.
13. **Trajets ponctuels et récurrents** (jours, heure, période de validité). Pas d'aller-retour dans une même réservation.
14. **Mode clair uniquement.** Pas de thème sombre.
15. **Carte** : Google Maps sera branché plus tard. La maquette utilise une carte de démonstration crédible, étiquetée « Données de démonstration ».

## 3. Références

- **Omarchy, mode clair** (https://omarchy.org/) : référence visuelle principale. Hiérarchie éditoriale, contrastes francs, grille rigoureuse, couple titres sans-serif / corps monospace, géométrie carrée.
- **Orwell** (https://www.orwell.au/) : retenue, grands titres, sections bien séparées, compositions asymétriques mais alignées, preuves de crédibilité sobres.
- **Template Elena Voss, 21st.dev** : **uniquement** la révélation des éléments au défilement (§9).

Ne reproduis ni pages, ni logos, ni contenus, ni identités. Construis une identité originale.

## 4. Design system — tokens exacts (à créer en variables Figma / CSS)

**Ces valeurs priment sur tout ce que tu pourrais déduire des références.**

### Couleurs (rôles, jamais des teintes)

| Rôle | Valeur | Usage |
|---|---|---|
| `bg` | `#FFFCF0` | Fond de page (ivoire) |
| `bg-subtle` | `#F2EFE4` | Sections alternées, bouton secondaire |
| `surface` | `#FFFCF0` | Panneaux et cartes (avec bordure) |
| `surface-raised` | `#FFFFFF` | Champs de saisie |
| `surface-muted` | `#E5E2D8` | Zones inactives, état désactivé |
| `surface-inverse` | `#100F0F` | Pied de page sombre exceptionnel |
| `text` | `#100F0F` | Texte principal |
| `text-secondary` | `#403E3C` | Descriptions |
| `text-muted` | `#575653` | Métadonnées, aides |
| `text-disabled` | `#878580` | États désactivés uniquement |
| `border` | `#D6D3C8` | Séparateurs |
| `border-control` | `#878580` | Bordure des champs (3,6:1) |
| `accent` | `#205EA6` | Action, lien, sélection, focus |
| `accent-hover` / `accent-pressed` | `#17477F` / `#12365F` | Survol, pression |
| `accent-soft` | `#E4EFFB` | Fond d'élément actif |
| `on-accent` | `#FFFFFF` | Texte sur l'accent |
| `accent-warm` | `#BC5215` | Détail éditorial rare, point de rendez-vous sur la carte. Jamais un statut |

Statuts (texte foncé sur fond clair, toujours accompagnés d'un libellé) :
succès `#48631F` sur `#E8EEDC` · avertissement `#805B00` sur `#FFF0C2` · erreur et urgence `#A22E27` sur `#FCE7E3` · information `#205EA6` sur `#E4EFFB` · neutre/en attente `#403E3C` sur `#F2EFE4`.
Le bleu est la couleur d'action : jamais un remplissage décoratif, jamais la couleur d'un statut.

### Typographie

- **Geist** : tous les titres (graisse 600). **JetBrains Mono** : corps, interface, boutons, champs, et données (prix, horaires, places, références de réservation).
- Échelle (px) : légende 12 · libellé 13 · secondaire 14 · **corps 16** · corps large 18 · H6 18 · H5 20 · H4 24 · H3 30 · H2 38 · H1 40 à 64 fluide · chiffre clé 28 · affichage 52 à 64. Sur mobile : titre d'écran 28/34, titre de section 22/28, titre de composant 18/24, texte 16/24.
- Interligne : corps 1,6 ; titres 1,2. Chiffres tabulaires. Pas de titres tout en capitales ; capitales + espacement 0,06 em réservés aux courtes métadonnées.
- **Longs textes** (textes juridiques, charte, aide) : Geist en lecture pour le confort.

### Espacement, grille, forme

- Base **4 px** : 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 120, 128.
- Web : conteneur 1280 px (1200 éditorial, 1360 recherche et carte), grille 12 colonnes (gouttière 24), lecture 768 px max. Mobile : marge 16 px, une colonne, zones de sécurité respectées.
- **Rayons : 0** pour cartes, tableaux, panneaux ; **4 px** pour boutons et champs ; **6 px** vignettes ; **8 px maximum** pour feuilles basses et modales ; pastille (999) seulement pour badges et filtres compacts. La géométrie est **carrée par défaut**.
- Bordure **1 px** (`border`) plutôt qu'une ombre. **Aucune ombre** par défaut ; seulement pour menus, modales et feuilles basses.
- Cibles tactiles : 44 px web, **48 dp** mobile. Boutons 44 à 48 px, champs 48 px, 52 px sur mobile.
- Icônes : Lucide, trait 1,75 px, 20 px (16 petit, 24 mis en avant). Jamais d'icône seule pour une action ambiguë.

### Carte (représentation de démonstration)

Terre `#F7F4EA`, eau `#E4EFFB`, parcs `#E8EEDC`, routes ivoire `#FFFCF0` bordées `#D6D3C8`, axes principaux `#E5E2D8`, libellés `#575653`. **Itinéraire** `#205EA6` (contour clair), **départ** `#205EA6`, **arrivée** `#100F0F`, **point de rendez-vous** `#BC5215`, position courante : point contrasté. Contrôles de zoom et de recentrage.

### Interdits

Dégradés, halos, blobs flous, verre ou flou, ombres épaisses ou répétées, bordures épaisses, 3D, illustrations abstraites sans rôle, esthétique SaaS générique, thème sombre, vert comme couleur d'action, emojis comme icônes, rayons de plus de 8 px.

## 5. Identité

Identité typographique **temporaire** : « Covoiturage Bénin » en Geist, avec un symbole simple (deux tracés qui se rejoignent ou se croisent) lisible à 16 px, utilisable en en-tête, favicon et icône d'application. Version horizontale (web) et compacte (mobile). Pas de voiture, de volant, de silhouette de chauffeur. Écrire sous la proposition : « Proposition temporaire, non validée juridiquement ».

## 6. Composants et états

Crée chaque composant avec ses états : normal, survol (web), focus clavier (anneau 3 px `accent`, décalé de 2 px), pressé, désactivé (couleur et contraste distincts, **jamais la seule opacité**), chargement (même largeur), erreur, succès.

- **Base** : Bouton (primaire, secondaire, contour, discret, danger, icône), champ, champ téléphone `+229`, saisie OTP, sélecteur de date et d'heure, compteur de places, liste, case, radio, interrupteur, recherche, onglets, contrôle segmenté (Liste/Carte), badge de statut, avatar (initiales de repli), séparateur, info-bulle, toast, modale, feuille basse, état vide, squelette, bannière d'information, bloc d'erreur, pagination, tableau.
- **Métier** : Carte de trajet, résumé d'itinéraire, carte conducteur, carte véhicule, indicateur de places (« 2 places disponibles »), bloc de participation, bloc de compatibilité (avec raisons), résumé de réservation, statut de réservation (libellé + action suivante), bloc de vérification, point de rendez-vous, message de chat, bloc d'urgence, confirmation de signalement.
- Un champ a **toujours un libellé visible** (le placeholder ne le remplace pas), une aide facultative, une erreur précise sous le champ. Une carte n'est une carte que si sa structure le justifie.

## 7. Contenu et ton

Français, tutoiement dans l'application mobile, vouvoiement sur le site et le back-office. Phrases directes. Verbe d'action en premier sur les boutons (« Rechercher un trajet », « Réserver une place », « Publier mon trajet »). Aucune promesse excessive (« 100 % sûr », « garanti »). Séparateur des milliers : espace insécable ; devise **FCFA**. Dates `JJ/MM/AAAA`, heures `07:15`, fuseau Bénin.

## 8. Accessibilité

Contraste AA minimum (4,5:1 pour le texte, 3:1 pour les contrôles). Statut = couleur **et** libellé. Titres hiérarchisés. Navigation clavier sur le web. Zones tactiles 44/48. Erreurs liées aux champs. Texte redimensionnable. Aucune information essentielle tronquée. Mouvement réduit respecté.

## 9. Mouvement (périmètre strict)

Seul mouvement ajouté : **révélation au défilement des pages éditoriales du site public**.
- Opacité 0→1 et translation verticale 18 px (10 px pour le petit texte), **480 ms**, courbe `cubic-bezier(0.22, 1, 0.36, 1)`, déclenchement à 18 % de visibilité, **une seule fois**.
- Cascade d'un groupe : 55 ms entre éléments, plafond 280 ms, 4 à 5 éléments maximum.
- Le contenu reste visible sans JavaScript et avec `prefers-reduced-motion`. Pas de saut de mise en page.
- **Jamais** sur : recherche, résultats, réservation, OTP, participation, chat, vérification, sécurité, urgence, back-office, carte interactive.
- Ailleurs : transitions fonctionnelles courtes (140 à 240 ms) pour focus, pression, ouverture de feuille. Pas de curseur personnalisé, de parallaxe, de défilement forcé, d'animation continue.

## 10. Données de démonstration (cohérentes partout)

Tout est fictif et **étiqueté « Données de démonstration »**. Un seul jeu de données, réutilisé dans la recherche, le détail, la réservation, le chat et le back-office.

- **Trajet A (aller)** : Cotonou, Étoile Rouge → Porto-Novo, Place Jean Bayol · mardi 13/10/2026 · départ 07:15, arrivée estimée 08:15 · 2 places · **1 750 FCFA** par place (distance estimée 35 km) · ponctuel.
- **Trajet B (retour)** : Porto-Novo → Cotonou · mardi 13/10/2026 · 17:30 · 3 places · 1 750 FCFA · récurrent lundi à vendredi, du 18/01/2027 au 16/04/2027.
- **Conducteur** : Koffi A. (fictif) · identité, permis et véhicule vérifiés · 4,8 sur 23 avis · 120 trajets terminés · véhicule Toyota Corolla grise, plaque `DEMO 0001`, 3 places passagers.
- **Passagère** : Awa (fictive), téléphone `+229 01 00 00 00 02`.
- **Réservation** : référence `RES-DEMO-0042` (JetBrains Mono), 1 place, total 1 750 FCFA, réglé directement au conducteur.
- **Compatibilité** (indicative, fictive) : « Très compatible » avec 3 raisons : départ proche, horaire compatible, place disponible.
- **Avis** fictifs ; **documents** : espaces réservés neutres, jamais de fausse pièce d'identité réelle.

## 11. Interactivité

Prototype navigable : navigation entre écrans, ouverture et fermeture des feuilles et modales, inversion départ/destination, filtres, bascule Liste/Carte, sélection d'un résultat, choix du nombre de places, récapitulatif, **simulation** de réservation et de ses états, publication simulée, OTP simulé (code de démonstration affiché dans une bannière « Démonstration »), changements d'état en back-office.

## 12. Ce que tu construis maintenant (et rien d'autre)

1. **Fondations** : variables (couleurs, statuts, typographie, espacement, rayons, bordures, tailles tactiles, mouvement).
2. **Page « Fondations »** : palette, statuts, échelle typographique, espacements, rayons, icônes, carte de démonstration.
3. **Page « Composants »** : tous les composants du §6 avec leurs états, en version mobile et web.
4. **Page « Logo »** : symbole et versions horizontale et compacte.
5. Structure du fichier : pages `Fondations`, `Composants`, `Logo`, `Mobile`, `Site public`, `Back-office`, `Données de démonstration`. Nomme les composants en PascalCase (`RideCard`, `StatusBadge`…).

Termine par une **liste de contrôle** : pour chaque règle des §4, §6, §8, indique « respectée » ou « écart » avec la raison. Attends ensuite le prompt suivant.
