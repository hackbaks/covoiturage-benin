> **Mise à jour :** la charte visuelle en vigueur est la **charte YENAWA** (`CHARTE_YENAWA.md`) : blanc et bleu `#1647C0`, Inter, icônes Lucide, angles 10/12/16 px. Les valeurs Flexoki / carrées / Geist / JetBrains Mono décrites plus bas sont l'état antérieur (voir `packages/design-system/src/legacy.ts`).

# Design system — Covoiturage Bénin

**Version 1.0 · Plateformes : site web, application mobile Android/iOS, back-office · Référence : Omarchy, mode clair (Flexoki Light)**

Spécification unique issue de la fusion des trois systèmes du dossier `design/` (voir [FUSION.md](FUSION.md)). Les valeurs vivent dans le package [`@covoiturage/design-system`](../../packages/design-system) ; ce document en donne le sens et les règles.

## 1. Intention

Une interface claire, précise et crédible pour un service de **partage de frais d'un trajet déjà prévu**, jamais un service de taxi : vocabulaire « trajet », « place disponible », « point de rendez-vous », « participation aux frais ».

1. **Clarté avant décoration** : chaque écran a une action principale évidente.
2. **Grille stricte, rythme éditorial** : alignements et espacements font la personnalité, pas les effets.
3. **Mode clair seul** : fond ivoire, contraste fort, surfaces distinguées par une bordure fine plutôt qu'une ombre.
4. **Confiance visible** : vérification, évaluations, règles de participation et outils de sécurité compréhensibles sans menu secondaire.
5. **Contexte local réel** : lieux, photos et exemples de Porto-Novo, Cotonou et alentours.
6. **Un système, deux rendus natifs** : tokens, noms, variantes et règles communs ; DOM d'un côté, React Native de l'autre.
7. **Mouvement limité** : révélation au défilement réservée aux pages éditoriales.

Interdits : dégradés décoratifs, effets verre ou flou, halos, ombres épaisses ou systématiques, illustrations 3D, mélange d'emojis et d'icônes.

## 2. Couleurs

Les composants utilisent des **rôles**, jamais une teinte de marque.

| Rôle | Valeur | Usage |
|---|---|---|
| `bg` | `#FFFCF0` | Fond de page |
| `bgSubtle` | `#F2EFE4` | Sections alternées, boutons secondaires |
| `surface` | `#FFFCF0` | Panneaux, cartes (avec bordure) |
| `surfaceRaised` | `#FFFFFF` | Champs de saisie, surface devant ressortir |
| `surfaceMuted` | `#E5E2D8` | Zones inactives, état désactivé |
| `surfaceInverse` | `#100F0F` | Bandeau ou pied de page sombre exceptionnel |
| `text` / `textSecondary` / `textMuted` | `#100F0F` / `#403E3C` / `#575653` | Texte (18,6 / 10,4 / 7,1 : 1 sur le fond) |
| `textDisabled` | `#878580` | États désactivés uniquement |
| `border` | `#D6D3C8` | Séparation par défaut |
| `borderStrong` | `#A8A59B` | Tableaux denses |
| `borderControl` | `#878580` | Bordure des champs (3,59:1, exigence WCAG 1.4.11) |
| `accent` / `accentHover` / `accentPressed` / `accentSoft` | `#205EA6` / `#17477F` / `#12365F` / `#E4EFFB` | Action, lien, sélection active, focus |
| `onAccent` | `#FFFFFF` | Texte sur l'accent |
| `accentWarm` | `#BC5215` | Détail éditorial rare, jamais un statut |
| `focusRing` | `#205EA6` | Anneau de focus (3 px) |

**Statuts** (texte foncé sur fond clair, tous au-dessus de 4,5:1) : succès `#48631F` / `#E8EEDC`, avertissement `#805B00` / `#FFF0C2`, danger `#A22E27` / `#FCE7E3`, information `#205EA6` / `#E4EFFB`, neutre `#403E3C` / `#F2EFE4`.

**Règles** : le bleu est la couleur d'action, pas un remplissage ; un état n'est jamais porté par la couleur seule (libellé obligatoire) ; la couleur d'un état métier n'est jamais celle de la marque ; tout nouveau token est nommé par son rôle.

## 3. Typographie

- **Geist** : titres. **JetBrains Mono** : corps, interface, données (prix, horaires, places, identifiants). **Geist** aussi pour les **longs textes de lecture** (textes juridiques) via le rôle `reading`.
- Échelle (px web / sp natif) : caption 12, label 13, body-sm 14, **body 16**, body-lg 18, h6 18, h5 20, h4 24, h3 30 (28 natif), h2 38 (32), h1 40–64 fluide (36), numeric-xl 28 ; affichage 52 et 64.
- Mobile : titre d'écran 28/34, titre de section 22/28, titre de composant 18/24, texte 16/24.
- Interligne du corps 1,6 ; titres 1,2. Chiffres tabulaires. Pas de titres en capitales ; `letter-spacing` réservé aux courtes métadonnées (0,06 à 0,12 em).
- Polices **auto-hébergées** (`@fontsource-variable/*` sur le web, `@expo-google-fonts/*` sur mobile) avec repli système : l'écran ne les attend jamais.

## 4. Espacement et mise en page

- Base **4 px** : 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 120, 128.
- Conteneur 1280 px (1200 éditorial, 1360 recherche et carte) ; lecture 768 px ; gouttière fluide 16–48 px ; grilles 12 / 8 / 4 colonnes (gouttière 24 / 20 / 16).
- Points de rupture : 640, 768, 1024, 1280, 1440.
- Natif : marge 16, zones sûres respectées, formulaires en une colonne.
- Cibles tactiles : **44 px** web, **48 dp** natif ; boutons 36 / 44 / 48 (52 natif), champs 48 (52).
- Sections : 64–128 px (éditorial), 32–72 px (produit), 20–24 px entre groupes de champs.

## 5. Géométrie

Rayons : **0** (cartes, tableaux), **2**, **4** (champs et boutons), **6**, **8** (plafond : feuilles basses, modales), **999** (badges et filtres compacts). Bordure 1 px (1,5 px pour le focus ou une séparation importante).

Ombres : aucune par défaut ; `popover`, `modal`, `sheet` pour les superpositions seulement. Couches : base 0, sticky 10, header 20, contrôles de carte 25, menu 30, voile 40, dialogue 50, toast 60, **urgence 70**.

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

Style clair et désaturé ([`maps.ts`](../../packages/design-system/src/maps.ts)) : terre `#F7F4EA`, eau `#E4EFFB`, parcs `#E8EEDC`, routes ivoire. **Départ** : accent ; **arrivée** : encre ; **point de rendez-vous** : orange foncé ; **trajet** : trait d'accent avec contour clair. La liste reste utilisable si la carte échoue ; les informations essentielles sont toujours en texte. Clés Google séparées par plateforme (web, Android, iOS), restreintes, avec quotas et alertes. États : chargement, erreur, vide, localisation refusée ou indisponible, réseau faible.

## 9. Accessibilité

Contrastes AA vérifiés par test ; focus clavier visible (3 px) ; libellés accessibles sur toutes les commandes ; aucune information portée par la seule couleur, position sur la carte ou mouvement ; mouvement réduit respecté ; faible débit et hors-ligne prévus ; localisation jamais exigée pour accéder à l'essentiel.

## 10. Utilisation dans le monorepo

| Surface | Mise en œuvre |
|---|---|
| Back-office (`apps/admin`) | `theme.css` + polices dans le layout, variables dans `globals.css`, alias historiques conservés |
| Mobile (`apps/mobile`) | `src/design/tokens.generated.ts` (généré), `src/ui/theme.ts`, `Text` (police), `kit.tsx` (composants) |
| Site public | à construire avec `theme.css` et `Reveal` sur les pages éditoriales |

Modifier une valeur : voir le [README du package](../../packages/design-system/README.md). Les tests refusent toute couleur ou police écrite en dur dans les applications, toute perte de token par rapport aux trois sources, tout contraste sous AA et tout écart entre CSS, tokens et fichier mobile.

## 11. Définition de « terminé »

Mêmes tokens partout ; mode clair cohérent ; titres, champs, boutons, cartes de trajet, statuts et espaces suivant l'échelle ; trajets toujours identifiables comme partagés ; cartes avec équivalent texte ; états vides, erreurs, chargements, expirations et permissions conçus ; mouvement cantonné aux pages éditoriales ; parcours clavier et lecteur d'écran ; essais visuels sur petit et grand mobile, tablette et bureau ; aucune dépendance d'animation ajoutée sans besoin.
