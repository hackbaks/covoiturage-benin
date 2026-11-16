# Charte TOUDZ (remplace la référence Omarchy / Flexoki)

Direction : **professionnelle, épurée, blanc et bleu**. Elle remplace la référence précédente (Omarchy mode clair, palette Flexoki, géométrie carrée, Geist + JetBrains Mono). Les noms de tokens sont conservés : seules les **valeurs** ont changé (les anciennes valeurs sont déclarées dans `packages/design-system/src/legacy.ts`).

| Élément | Valeur |
|---|---|
| Marque | **TOUDZ**, mention « Covoiturage », signature « Everything. Connected. » (carte de marque fournie) |
| Fond / texte | `#FFFFFF` / `#0B1B33` (17,2:1) |
| Accent (action) | `#1646C4` (7,8:1 sur blanc), survol `#113A9F`, appui `#0D2E80`, teinte douce `#EAF0FF` |
| Succès / erreur / attente | vert `#137A3A` sur `#E6F6EC` · rouge `#B42318` sur `#FEECEA` · ambre `#8A5100` sur `#FFF4DB` |
| Police | **Inter** (web : `@fontsource-variable/inter` ; mobile : `@expo-google-fonts/inter`), codes en monospace système |
| Angles | contrôles 10 px, cartes 12 px (`--radius-card`, `cardRadius`), grands panneaux 16 px, pastilles complètes |
| Ombres | aucune par défaut ; superpositions seulement, très légères |
| Icônes | **Lucide**, traits fins (1,75), jamais d'emoji (`lucide-react` web/console, `lucide-react-native` mobile) |
| Icône d'installation | tuile bleue `#1646C4`, mot-symbole TOUDZ blanc (Inter ExtraBold), version « maskable » avec marge de sécurité |

## À valider par le porteur du projet
- Le renommage « Covoiturage Bénin » → « TOUDZ » touche les textes visibles de l'interface ; les **textes juridiques** (`docs/gestion`, conditions, confidentialité) n'ont pas été modifiés et devront être relus par un professionnel.
- La signature « Everything. Connected. » est en anglais, reprise de la carte de marque ; la mention « Marketplace » de la carte n'a pas été reprise (l'application est un service de covoiturage).
- Taille et police : choix de l'équipe, modifiables (un seul endroit : `tokens.ts` + `theme.css`).
