# Design system — Covoiturage Bénin

**Version 1.1 · Plateformes : site web, application mobile Android/iOS, back-office · Référence : palette et style des maquettes Figma de l'étape 8**

Spécification unique issue de la fusion des trois systèmes du dossier `design/` (voir [FUSION.md](FUSION.md)). La référence visuelle (décision du propriétaire du produit, voir la décision du 21 octobre 2026 dans [FUSION.md](FUSION.md)) remplace Omarchy / Flexoki Light. Les valeurs vivent dans le package [`@covoiturage/design-system`](../../packages/design-system) ; ce document en donne le sens et les règles.

## 1. Intention

Une interface claire, précise et crédible pour un service de **partage de frais d'un trajet déjà prévu**, jamais un service de taxi : vocabulaire « trajet », « place disponible », « point de rendez-vous », « participation aux frais ».

1. **Clarté avant décoration** : chaque écran a une action principale évidente.
2. **Grille stricte, rythme éditorial** : alignements et espacements font la personnalité, pas les effets.
3. **Mode clair seul** : fond rosé très clair, surfaces blanches à fine bordure, contraste fort ; pas d'ombre sur les cartes, une seule ombre très légère pour l'en-tête et la barre d'onglets.
4. **Confiance visible** : vérification, évaluations, règles de participation et outils de sécurité compréhensibles sans menu secondaire.
5. **Contexte local réel** : lieux, photos et exemples de Porto-Novo, Cotonou et alentours.
6. **Un système, deux rendus natifs** : tokens, noms, variantes et règles communs ; DOM d'un côté, React Native de l'autre.
7. **Mouvement limité** : révélation au défilement réservée aux pages éditoriales.

Interdits : dégradés décoratifs, effets verre ou flou (le flou d'arrière-plan n'est pas repris : il exigerait une dépendance native), halos, ombres épaisses ou systématiques, illustrations 3D, mélange d'emojis et d'icônes. Signatures visuelles des maquettes : pastilles de statut, icônes dans des ronds teintés, avatars à initiales, étiquettes « eyebrow ».

## 2. Couleurs

Les composants utilisent des **rôles**, jamais une teinte de marque. Les valeurs marquées *Figma* sont relevées à l'identique dans les maquettes de l'étape 8 ; les valeurs *dérivées* complètent les rôles que les maquettes ne fournissent pas, dans la même famille (palette Material 3 teintée bleu). Contrastes WCAG 2.x calculés avec `src/contrast.ts` et vérifiés par `test/contrast.test.ts`.

| Rôle | Valeur | Origine | Usage |
|---|---|---|---|
| `bg` | `#FDF8F7` | Figma | Fond de page |
| `bgSubtle` | `#F7F2F2` | Figma (surface atténuée) | Sections alternées, boutons secondaires |
| `surface` | `#F2EDEC` | Figma | Panneaux sur le fond, repos des puces |
| `surfaceRaised` | `#FFFFFF` | Figma | Champs de saisie et cartes (avec fine bordure) |
| `surfaceMuted` | `#ECE7E6` | Figma (surface forte) | Zones inactives, état désactivé |
| `surfaceInverse` / `textOnInverse` | `#313030` / `#F4EFEF` | dérivé (11,6:1) | Bandeau ou pied de page sombre exceptionnel |
| `text` | `#1C1B1B` | Figma | Texte (16,3:1 sur le fond) |
| `textSecondary` = `textMuted` | `#424751` | Figma | Texte secondaire et discret (8,9:1 sur le fond, 7,6:1 sur la surface forte) |
| `textDisabled` | `#727783` | dérivé | États désactivés uniquement (4,3:1, exempté) |
| `border` | `#C2C6D3` | dérivé | Séparation par défaut (décorative, 1,6:1) |
| `borderStrong` | `#A3A7B4` | dérivé | Tableaux denses (2,3:1 : jamais pour un champ) |
| `borderControl` | `#727783` | dérivé | Bordure des champs : 4,3:1 sur le fond, 3,7:1 sur la surface forte (WCAG 1.4.11, 3:1) |
| `accent` | `#004686` | Figma | Action, lien, sélection active, focus (9,0:1 sur le fond) |
| `accentHover` / `accentPressed` | `#003A73` / `#002A57` | dérivé | Survol, pressé (blanc dessus : 11,3:1 et 14,3:1) |
| `accentSoft` | `#D8E2FF` | dérivé | Fond doux de l'action, sélection, icône dans un rond teinté (accent dessus : 7,3:1) |
| `onAccent` | `#FFFFFF` | Figma | Texte sur l'accent (9,5:1) |
| `accentWarm` | `#A14000` | Figma | Orange brique d'attention : texte lisible sur toutes les surfaces (≥ 5,3:1, 6,1:1 sur le fond), jamais un statut critique |
| `accentWarmSoft` | `#FFDBCC` | Figma | Fond clair de l'orange |
| `onAccentWarmSoft` | `#351000` | Figma | Texte sur `accentWarmSoft` (13,3:1) |
| `accentWarmVivid` | `#FF8445` | Figma | Décoratif seulement (remplissage de barre de progression) : 2,3:1 sur le fond, **jamais pour du texte** |
| `error` / `onError` | `#BA1A1A` / `#FFFFFF` | Figma | Erreur : texte (6,1:1 sur le fond) ou remplissage sous texte blanc (6,5:1) |
| `errorSoft` / `onErrorSoft` | `#FFDAD6` / `#93000A` | Figma | Fond d'erreur et son texte (7,2:1) |
| `focusRing` | `#004686` | Figma (accent) | Anneau de focus (3 px) |

**Statuts** (texte foncé sur fond clair, tous au-dessus de 4,5:1 sur leur fond *et* sur chaque surface) : succès `#1B5E32` / `#D7F0DC` (6,5:1), avertissement (orange brique) `#7D3200` / `#FFDBCC` (7,0:1), danger `#93000A` / `#FFDAD6` (7,2:1), information `#004686` / `#D8E2FF` (7,3:1), neutre `#424751` / `#ECE7E6` (7,6:1). Le champ `source` (`#2E7D32`, `#A14000`, `#BA1A1A`, `#004686`, `#727783`) sert aux pastilles et points de couleur (≥ 3:1 sur le fond).

**Contrastes particuliers, documentés** :
- `#A14000` sur `#FFDBCC` atteint 5,0:1 (suffisant) ; `#BA1A1A` sur `#FFDAD6` aussi (5,0:1). On leur préfère néanmoins les textes dédiés de Figma (`onAccentWarmSoft`, `onErrorSoft`) pour le petit texte sur ces fonds.
- Le texte d'un statut « avertissement » est un orange plus foncé que la valeur Figma (`#7D3200` au lieu de `#A14000`) pour dépasser 6:1 en petit corps ; `#A14000` reste la teinte de la pastille.
- `#FF8445` (2,3:1) est réservé au décor.
- Les trois bordures (`border`, `borderStrong`, `borderControl`) ne se substituent pas : seul `borderControl` marque un champ.

**Règles** : le bleu est la couleur d'action, pas un remplissage ; un état n'est jamais porté par la couleur seule (libellé obligatoire) ; la couleur d'un état métier n'est jamais celle de la marque ; tout nouveau token est nommé par son rôle.

## 3. Typographie

- **Geist** (gras, 600 à 700) : titres, sans majuscules. **Source Serif 4** (police à empattements, 400/500/700) : corps de texte et interface, y compris les longs textes de lecture (rôle `reading`, désormais identique au corps). **Geist** aussi pour les **chiffres et montants de données** (prix, horaires, places) avec chiffres tabulaires (`font-variant-numeric: tabular-nums`, classe `.ds-numeric`, famille `numeric`). **JetBrains Mono** reste définie (famille `mono`, jamais supprimée) mais n'est plus la police du corps.
- Échelle (px web / sp natif) : caption 12, label 13, body-sm 14, **body 16**, body-lg 18, h6 18, h5 20, h4 24, h3 30 (28 natif), h2 38 (32), h1 40–64 fluide (36), numeric-xl 28 ; affichage 52 et 64.
- **Eyebrow** (nouveau rôle, classe `.ds-eyebrow`, `typography.eyebrow`) : petite étiquette au-dessus d'un titre ou d'un groupe (« TRAJET DU JOUR »). Geist 600, **11 px (10 px au minimum)**, interligne 1,3, **majuscules autorisées**, interlettrage 0,08 em (plage admise 0,06 à 0,12 em), couleur `textMuted` (au moins 4,5:1 sur toutes les surfaces). C'est le seul rôle où les majuscules sont permises : **les titres restent sans majuscules**.
- Mobile : titre d'écran 28/34, titre de section 22/28, titre de composant 18/24, texte 16/24.
- Interligne du corps 1,6 ; titres 1,2. Pas de titres en capitales ; `letter-spacing` réservé aux courtes métadonnées et aux eyebrow.
- Polices **auto-hébergées** (`@fontsource-variable/*` sur le web : `geist`, `source-serif-4`, `jetbrains-mono` ; `@expo-google-fonts/*` sur mobile) avec repli système (`ui-serif, Georgia, serif` pour le corps) : l'écran ne les attend jamais.

## 4. Espacement et mise en page

- Base **4 px** : 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 120, 128.
- Conteneur 1280 px (1200 éditorial, 1360 recherche et carte) ; lecture 768 px ; gouttière fluide 16–48 px ; grilles 12 / 8 / 4 colonnes (gouttière 24 / 20 / 16).
- Points de rupture : 640, 768, 1024, 1280, 1440.
- Natif : marge 16, zones sûres respectées, formulaires en une colonne.
- Cibles tactiles : **44 px** web, **48 dp** natif ; boutons 36 / 44 / 48 (52 natif), champs 48 (52).
- Sections : 64–128 px (éditorial), 32–72 px (produit), 20–24 px entre groupes de champs.

## 5. Géométrie

Rayons : **0** (cartes, tableaux), **2**, **4** (champs et boutons), **6**, **8** (plafond : feuilles basses, modales), **999** (badges et filtres compacts). Bordure 1 px (1,5 px pour le focus ou une séparation importante).

Ombres : **aucune par défaut**. Seule exception : `header` (`0 1px 3px` à 6 % d'opacité, encre `#1C1B1B`), très légère, **réservée à l'en-tête et à la barre d'onglets** (classe `.ds-header-shadow`, `headerShadow` en natif). `popover`, `modal`, `sheet` servent aux superpositions seulement. Aucune autre ombre n'est autorisée ; ni flou, ni dégradé. Couches : base 0, sticky 10, header 20, contrôles de carte 25, menu 30, voile 40, dialogue 50, toast 60, **urgence 70**.

## 6. Mouvement

Périmètre : **révélation au défilement des pages éditoriales** (opacité + translation de 18 px, 480 ms, courbe `cubic-bezier(0.22, 1, 0.36, 1)`, déclenchement à 18 %, une seule fois, cascade de 55 ms plafonnée à 280 ms). Durées d'interface : 140 ms (état), 220 ms (transition), 240 ms (déploiement).

Interdit : curseur personnalisé, parallaxe forte, défilement forcé, animation d'arrière-plan continue, révélation sur les écrans de **réservation, OTP, participation, sécurité, urgence ou administration**. Le contenu reste visible sans JavaScript ; `prefers-reduced-motion` supprime translations et cascades. Composant : `Reveal` (CSS + `IntersectionObserver`, aucune dépendance).

## 7. Composants

Noms, variantes et états communs au web et au mobile ([`components.ts`](../../packages/design-system/src/components.ts)).

- **Boutons** : `primary` (accent), `secondary` (fond atténué), `outline`, `quiet`, `danger`, `icon` ; alias `tertiary`, `destructive`, `icon-only`. Verbe d'action en premier. Chargement : même largeur, double déclenchement empêché. Désactivé : couleur et contraste distincts, jamais la seule opacité. Une seule action primaire par zone.
- **Champs** : libellé visible au-dessus, bordure `borderControl`, focus par bordure d'accent épaissie, aide, erreur précise sous le champ (rôle `alert`), valeur conservée. Téléphone avec `+229` explicite ; OTP avec renvoi temporisé ; dates dans le fuseau `Africa/Porto-Novo`.
- **Statuts** : `verified`, `pending`, `expired`, `cancelled`, `confirmed`, `full`, `reported`, `blocked` et états de réservation, chacun avec **teinte et libellé** ([`status.ts`](../../packages/design-system/src/status.ts)). Ne jamais afficher « vérifié » sans vérification réelle.
- **Domaine** : `RideCard`, `RouteSummary`, `DriverTrustSummary`, `VehicleSummary`, `SeatAvailability`, `MeetingPoint`, `FareBreakdown` (jamais présenté comme un tarif de taxi), `MatchingExplanation` (score toujours expliqué), `BookingStatus`, `RecurringSchedule`, `RatingSummary`, `ShareTrip`, `EmergencyAction` (zone distincte, intitulé explicite, jamais cachée derrière un geste).
- **Structure** : `Surface`, `Avatar` (initiales de repli), `Skeleton`, `BottomSheet`, `Dialog`, `Toast`, `InlineAlert`, `SegmentedControl` (Carte/Liste, Ponctuel/Récurrent).
- **Back-office** : mêmes couleurs, polices, champs et statuts, avec plus de densité ; `MetricTile`, `DataTable`, `VerificationQueue`, `ModerationPanel`, `AuditLog`. Actions destructrices séparées et confirmées.
- **États à prévoir sur chaque écran métier** : chargement, résultat, aucun résultat, erreur réseau, permission refusée, service tiers indisponible, action de récupération.

## 8. Cartographie

Style clair et désaturé ([`maps.ts`](../../packages/design-system/src/maps.ts)) : terre `#F5EFEE`, eau `#D8E2FF`, parcs `#DCEFDF`, routes blanches. **Départ** : accent ; **arrivée** : encre ; **point de rendez-vous** : orange brique ; **trajet** : trait d'accent avec contour clair. La liste reste utilisable si la carte échoue ; les informations essentielles sont toujours en texte. Clés Google séparées par plateforme (web, Android, iOS), restreintes, avec quotas et alertes. États : chargement, erreur, vide, localisation refusée ou indisponible, réseau faible.

## 9. Accessibilité

Contrastes AA vérifiés par test (4,5:1 pour le texte, y compris les eyebrow de 11 px ; 3:1 pour la bordure des champs et les composants) ; focus clavier visible (3 px) ; libellés accessibles sur toutes les commandes ; aucune information portée par la seule couleur, position sur la carte ou mouvement ; mouvement réduit respecté ; faible débit et hors-ligne prévus ; localisation jamais exigée pour accéder à l'essentiel.

## 10. Utilisation dans le monorepo

| Surface | Mise en œuvre |
|---|---|
| Back-office (`apps/admin`) | `theme.css` + polices dans le layout, variables dans `globals.css`, alias historiques conservés |
| Mobile (`apps/mobile`) | `src/design/tokens.generated.ts` (généré), `src/ui/theme.ts`, `Text` (police), `kit.tsx` (composants) |
| Site public | à construire avec `theme.css` et `Reveal` sur les pages éditoriales |

Modifier une valeur : voir le [README du package](../../packages/design-system/README.md). Les tests refusent toute couleur ou police écrite en dur dans les applications, toute perte de token par rapport aux trois sources, tout contraste sous AA et tout écart entre CSS, tokens et fichier mobile.

## 11. Définition de « terminé »

Mêmes tokens partout ; mode clair cohérent ; titres, champs, boutons, cartes de trajet, statuts et espaces suivant l'échelle ; trajets toujours identifiables comme partagés ; cartes avec équivalent texte ; états vides, erreurs, chargements, expirations et permissions conçus ; mouvement cantonné aux pages éditoriales ; parcours clavier et lecteur d'écran ; essais visuels sur petit et grand mobile, tablette et bureau ; aucune dépendance d'animation ajoutée sans besoin.
