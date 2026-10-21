# Fusion des trois design systems

Le dossier [`design/`](../../design) contient trois spécifications. Elles ont été fusionnées en **un seul design system**, [`packages/design-system`](../../packages/design-system), dont la référence visuelle est, depuis la décision du 21 octobre 2026 ci-dessous, la **palette et le style des maquettes Figma de l'étape 8** (Omarchy en mode clair avait été la référence jusque-là).

| Nom court | Source | Direction |
|---|---|---|
| **Flexoki** (référence) | `covoiturage-design-system.zip` | Omarchy mode clair : palette Flexoki Light (fond ivoire `#FFFCF0`), titres Geist, corps JetBrains Mono, angles carrés, un seul accent bleu `#205EA6` |
| **Inter** | `covoiturage-benin-design-system.zip` | Palette bleu-gris, police Inter, rayons de 4 à 20 px ; apporte cartographie, mouvement détaillé, composant `Reveal`, tailles tactiles, couches z |
| **canvas** | `DESIGN_SYSTEM_COVOITURAGE_BENIN.md` | Palette « canvas », Geist + monospace pour les métadonnées, rayons de 4 à 16 px ; apporte états métier, ombres de superposition, largeurs de mise en page, structure éditoriale |

## Décision du 21 octobre 2026 : les maquettes Figma de l'étape 8 remplacent Omarchy

**Décision du propriétaire du produit** : le design system adopte partout (mobile, back-office, site) la palette et le style des maquettes Figma de l'étape 8, à la place d'Omarchy / Flexoki Light. Les écrans doivent ressembler aux maquettes : fond rosé très clair, surfaces blanches à fine bordure, bleu profond d'action, orange « brique » pour l'attention, rouge pour l'erreur, corps en police à empattements, titres Geist gras, étiquettes « eyebrow » en majuscules espacées, en-tête à légère ombre, pastilles de statut, icônes dans des ronds teintés, avatars à initiales. Les écrans eux-mêmes seront retravaillés à l'étape suivante ; cette décision ne change que les jetons, les polices et la documentation.

Ce que la décision change (la règle 1 de fusion, « la référence l'emporte », vaut désormais pour les maquettes Figma) :

| Sujet | Avant (Flexoki / Omarchy) | **Maintenant (Figma, étape 8)** |
|---|---|---|
| Fond / surface atténuée / surface / surface forte | `#FFFCF0` / `#F2EFE4` / `#FFFCF0` / `#E5E2D8` | **`#FDF8F7` / `#F7F2F2` / `#F2EDEC` / `#ECE7E6`** (surface élevée `#FFFFFF` inchangée) |
| Texte / texte secondaire et discret | `#100F0F` / `#403E3C`, `#575653` | **`#1C1B1B` / `#424751`** (les deux rôles partagent la valeur) |
| Action | `#205EA6` | **`#004686`** (survol `#003A73`, pressé `#002A57`, fond doux `#D8E2FF`) |
| Attention | orange `#BC5215` | **orange brique `#A14000`**, fond clair `#FFDBCC`, texte sur ce fond `#351000`, orange vif décoratif `#FF8445` |
| Erreur | danger `#A22E27` / `#FCE7E3` | **`#BA1A1A`**, fond `#FFDAD6`, texte sur ce fond `#93000A` ; nouveaux rôles `error`, `errorSoft`, `onErrorSoft`, `onError` |
| Corps / titres / chiffres | JetBrains Mono / Geist / JetBrains Mono | **Source Serif 4 / Geist gras / Geist à chiffres tabulaires** ; JetBrains Mono reste définie (`mono`) |
| Étiquettes | métadonnées 0,06 à 0,12 em | **nouveau rôle `eyebrow`** (10–11 px, majuscules autorisées, 0,08 em, texte discret) ; les titres restent sans majuscules |
| Ombres | aucune par défaut | idem, plus **le jeton `header`** (très léger, en-tête et barre d'onglets seulement) ; aucune autre ombre ; ni flou ni dégradé |

**Valeurs dérivées** (rôles non fournis par les maquettes, dans la même famille Material 3 teintée bleu) : bordure `#C2C6D3`, bordure forte `#A3A7B4`, bordure de champ `#727783` (4,3:1 sur le fond, 3,7:1 sur la surface forte), fond doux d'action `#D8E2FF`, survol et pressé de l'action, texte désactivé `#727783`, surface inverse `#313030` avec texte `#F4EFEF`, statuts (succès `#1B5E32` sur `#D7F0DC`, avertissement `#7D3200` sur `#FFDBCC`, information `#004686` sur `#D8E2FF`, neutre `#424751` sur `#ECE7E6`), palette cartographique (terre `#F5EFEE`, eau `#D8E2FF`, parcs `#DCEFDF`, routes `#FFFFFF`). Chaque paire texte/fond est vérifiée à 4,5:1 (3:1 pour la bordure des champs et les composants) par `test/contrast.test.ts` ; le détail est dans la section 2 de [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

**Écarts d'accessibilité traités** : `#A14000` sur `#FFDBCC` (5,0:1) et `#BA1A1A` sur `#FFDAD6` (5,0:1) passent AA et sont conservés ; on y préfère toutefois `#351000` et `#93000A` pour le petit texte. `#FF8445` (2,3:1) est cantonné au décor. Le texte d'un statut « avertissement » est `#7D3200`, plus foncé que la valeur Figma, pour dépasser 6:1.

**Rien n'est supprimé** : les anciennes valeurs Flexoki restent dans `src/legacy.ts` (`intentionalChanges`, avec valeur d'origine et valeur actuelle de chaque jeton modifié) et la palette de base Flexoki (`palette.paper`, `palette.blue`…) reste définie. `test/no-regression.test.ts` exige que toute différence avec la source Flexoki soit déclarée avec sa valeur d'origine exacte.

**Non repris** : le flou d'arrière-plan (nécessiterait une dépendance native) et les dégradés.

## Règle de fusion

1. **La référence l'emporte.** Tout conflit de valeur (couleur, police, rayon, durée) est tranché en faveur de la référence : d'abord Flexoki (Omarchy en mode clair), puis, depuis le 21 octobre 2026, les maquettes Figma de l'étape 8 pour les couleurs, les polices et les ombres ; les rayons, durées et seuils restent ceux de Flexoki.
2. **Rien n'est perdu.** Tout ce que « Inter » ou « canvas » apportent et que la référence ne couvre pas est conservé (tokens, composants, états, règles).
3. **Les anciens noms restent valables.** Chaque token des trois sources a une correspondance (`src/legacy.ts`) ; chaque variable CSS d'origine reste définie en alias (`--color-canvas`, `--color-brand-primary`, `--cb-color-accent`…).
4. **Garde-fou automatique.** `test/no-regression.test.ts` parcourt les fichiers sources d'origine (copiés dans `test/fixtures/`) et échoue si un token est perdu.

## Limite à connaître (historique, avant la décision du 21 octobre 2026)

Je n'ai pas pu lire les styles du site omarchy.org lui-même (la page obtenue ne contient que du texte, sans feuille de style). La référence repose donc sur la spécification « Flexoki », qui identifie Flexoki Light comme thème clair d'Omarchy, avec ses valeurs exactes. Si le site utilise d'autres valeurs, il suffit de les changer dans `packages/design-system/src/tokens.ts` : les tests, le CSS et le mobile se resynchronisent.

## Conflits résolus (la référence l'emporte)

Le tableau ci-dessous donne les valeurs de la fusion initiale ; pour les couleurs et polices, voir la décision du 21 octobre 2026 (fond `#FDF8F7`, texte `#1C1B1B`, accent `#004686`, corps Source Serif 4).

| Sujet | Inter | canvas | **Unifié (référence)** |
|---|---|---|---|
| Fond | `#FAF9F6` | `#F7F7F4` | **`#FFFCF0`** |
| Texte principal | `#191D24` | `#171B22` | **`#100F0F`** |
| Accent d'action | `#2B55D4` | `#244EDB` | **`#205EA6`** |
| Police de corps | Inter | Geist | **JetBrains Mono** |
| Police de titres | Inter | Geist | **Geist** |
| Rayons | 4, 8, 12, 16, 20 px | 4, 8, 12, 16 px | **0, 2, 4, 6, 8 px** (plafond à 8 px) |
| Durée de révélation | 500 ms | 560 ms | **480 ms** |
| Cascade | 72 ms | 64 ms | **55 ms** (plafond 280 ms) |
| Seuil de déclenchement | 14 % | 12–18 % | **18 %** |
| Point de rupture le plus large | 1536 px | 1440 px | **1440 px** |
| Largeur de contenu | 1240 px | 1200 px (éditorial), 1360 px (recherche) | **1280 px**, avec 1200 px et 1360 px conservés pour l'éditorial et la recherche |
| Carte et marqueurs | bleu-gris | — | **recolorés sur la palette de référence** |

Ces écarts sont consignés dans `src/legacy.ts` (`intentionalChanges`) et vérifiés par test.

## Apports conservés des deux autres systèmes

- **Inter** : `mapPalette` et style Google Maps de repli (recolorés), `controlSize` (cibles 36/44/48/52), `zIndex` (dont `emergency`), échelle de tailles brute (`xs` à `display`), durées `expand`, `revealSmall`, `press`, courbes `enter` et `exit`, composant `Reveal` (CSS + `IntersectionObserver`, sans dépendance).
- **canvas** : `surfaceInverse`, `accentWarm`, ombres `popover` et `sheet`, `display-lg`/`display-xl`, échelle mobile (28/22/18), espacements 30 et 32, états métier (`verified`, `pending`, `expired`, `cancelled`, `confirmed`, `full`, `reported`, `blocked`), règles éditoriales (pas de dégradé, pas de verre, pas d'ombre systématique).
- **Flexoki** : tout, tel quel, sauf les deux corrections ci-dessous.

## Anomalies relevées dans les sources, et corrections

| # | Constat | Correction |
|---|---|---|
| 1 | Flexoki demande une bordure de champ « forte » `#A8A59B` **et** un contraste d'au moins 3:1 pour les contrôles ; `#A8A59B` n'atteint que 2,4:1 sur le fond ivoire | Nouveau token `borderControl` = `#878580` (3,59:1, couleur de la palette Flexoki). `borderStrong` reste pour les tableaux. Test de contraste dédié |
| 2 | Flexoki : corps de texte web à 15 px dans le document, 16 px dans ses tokens | 16 px partout (lisibilité, pas de zoom automatique sur iOS) ; le back-office utilise 15 px par choix de densité |
| 3 | « canvas » demande une sans-serif pour la lecture prolongée, la référence une monospace pour tout le corps | Interface en monospace (référence) ; rôle `reading` (Geist) réservé aux longs textes (textes juridiques) |
| 4 | Le composant `Reveal` d'« Inter » avait ses seuils et délais en dur, différents de ses propres tokens | Lus depuis `motion` (une seule source) |
| 5 | Flexoki propose `motion/react` pour la révélation ; les deux autres demandent de ne pas ajouter de dépendance d'animation | CSS + `IntersectionObserver`, aucune dépendance |
| 6 | Trois organisations de paquets différentes (`design-system`, `design-tokens`, `design-tokens` + `ui-web` + `ui-mobile`) | Un seul package `@covoiturage/design-system` |
| 7 | `textTertiary` d'« Inter » et de « canvas » (`#747C87`) est sous 4,5:1 ; son équivalent Flexoki `#878580` aussi (3,59:1) | `textTertiary` pointe vers `textMuted` (`#575653`, 7,14:1) ; `textDisabled` (`#878580`) réservé aux états désactivés |
| 8 | L'application mobile et le back-office utilisaient une cinquième palette (vert `#0B7A4B`, thème sombre) | Remplacée par le design system ; thème clair unique |

## Contrôle des valeurs

`test/no-regression.test.ts` compare **chaque valeur** des trois sources au design system unifié (les fichiers de référence sont dans `test/fixtures/`, y compris « canvas », recopiée de son document). Une différence non déclarée dans `src/legacy.ts` (`intentionalChanges`) fait échouer le test, de même qu'une déclaration qui ne correspond à aucune différence réelle. Les différences déclarées couvrent notamment : palettes (« Inter » et « canvas » remplacées par Flexoki), polices, interlignes (1,08 → 1,12 ; 1,16 → 1,2 ; 1,5 → 1,6), rayons plafonnés à 8 px, révélation (500 ou 560 → 480 ms), courbe d'accélération, seuil de déclenchement (14 → 18 %), cascade (72 ou 64 → 55 ms), ombres teintées sur l'encre de référence, point de rupture 1536 → 1440 px.

## Décisions à confirmer

- **Mode sombre supprimé.** Les trois spécifications sont claires seulement et la consigne désigne le mode clair : le thème sombre du back-office et de l'application mobile n'existe plus. Une variante sombre officielle (Flexoki Dark) pourra être ajoutée si vous le souhaitez.
- **Vert supprimé.** Le vert d'action historique laisse place au bleu de la référence ; le vert ne sert plus qu'au statut « succès ».
