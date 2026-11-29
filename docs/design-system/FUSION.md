> **Mise à jour :** la charte visuelle en vigueur est la **charte YENAWA** (`CHARTE_YENAWA.md`) : blanc et bleu `#1647C0`, Inter, icônes Lucide, angles 10/12/16 px. Les valeurs Flexoki / carrées / Geist / JetBrains Mono décrites plus bas sont l'état antérieur (voir `packages/design-system/src/legacy.ts`).

# Fusion des trois design systems

Le dossier [`design/`](../../design) contient trois spécifications. Elles ont été fusionnées en **un seul design system**, [`packages/design-system`](../../packages/design-system), dont la référence visuelle est **Omarchy en mode clair**.

| Nom court | Source | Direction |
|---|---|---|
| **Flexoki** (référence) | `covoiturage-design-system.zip` | Omarchy mode clair : palette Flexoki Light (fond ivoire `#FFFCF0`), titres Geist, corps JetBrains Mono, angles carrés, un seul accent bleu `#205EA6` |
| **Inter** | `covoiturage-benin-design-system.zip` | Palette bleu-gris, police Inter, rayons de 4 à 20 px ; apporte cartographie, mouvement détaillé, composant `Reveal`, tailles tactiles, couches z |
| **canvas** | `DESIGN_SYSTEM_COVOITURAGE_BENIN.md` | Palette « canvas », Geist + monospace pour les métadonnées, rayons de 4 à 16 px ; apporte états métier, ombres de superposition, largeurs de mise en page, structure éditoriale |

## Règle de fusion

1. **La référence l'emporte.** Tout conflit de valeur (couleur, police, rayon, durée) est tranché en faveur de Flexoki, car c'est elle qui reproduit Omarchy en mode clair.
2. **Rien n'est perdu.** Tout ce que « Inter » ou « canvas » apportent et que la référence ne couvre pas est conservé (tokens, composants, états, règles).
3. **Les anciens noms restent valables.** Chaque token des trois sources a une correspondance (`src/legacy.ts`) ; chaque variable CSS d'origine reste définie en alias (`--color-canvas`, `--color-brand-primary`, `--cb-color-accent`…).
4. **Garde-fou automatique.** `test/no-regression.test.ts` parcourt les fichiers sources d'origine (copiés dans `test/fixtures/`) et échoue si un token est perdu.

## Limite à connaître

Je n'ai pas pu lire les styles du site omarchy.org lui-même (la page obtenue ne contient que du texte, sans feuille de style). La référence repose donc sur la spécification « Flexoki », qui identifie Flexoki Light comme thème clair d'Omarchy, avec ses valeurs exactes. Si le site utilise d'autres valeurs, il suffit de les changer dans `packages/design-system/src/tokens.ts` : les tests, le CSS et le mobile se resynchronisent.

## Conflits résolus (la référence l'emporte)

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
