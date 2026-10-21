# @covoiturage/design-system

Design system **unique** de Covoiturage Bénin : fusion des trois spécifications du dossier `design/`, référence visuelle : **palette et style issus des maquettes Figma de l'étape 8** (fond rosé, bleu profond d'action, orange brique, corps à empattements). Elle remplace Omarchy / Flexoki Light, dont les valeurs restent dans `src/legacy.ts`.

- Spécification complète : [`docs/design-system/DESIGN_SYSTEM.md`](../../docs/design-system/DESIGN_SYSTEM.md)
- Décisions de fusion et anomalies corrigées : [`docs/design-system/FUSION.md`](../../docs/design-system/FUSION.md)
- Aperçu visuel : ouvrir [`preview.html`](preview.html) dans un navigateur

## Contenu

| Import | Rôle |
|---|---|
| `@covoiturage/design-system` | Tokens, mouvement, cartographie, états métier, contrats de composants |
| `…/tokens` | `colors`, `palette`, `typography`, `spacing`, `layout`, `radius`, `shadow`, `controlSize`, `breakpoints`, `zIndex` |
| `…/theme.css` | Variables CSS (canoniques + alias des trois sources) et styles de base |
| `…/motion`, `…/maps`, `…/status`, `…/components` | Mouvement, palette et style Google Maps, états métier, contrats |
| `…/native` | Thème React Native (clés historiques de l'application conservées) |
| `…/web/Reveal`, `…/web/reveal.css` | Révélation au défilement (pages éditoriales uniquement) |
| `…/contrast`, `…/legacy` | Calcul de contraste WCAG, correspondance avec les tokens d'origine |

## Utilisation

**Web (Next.js)** : dans le layout racine, importer `@covoiturage/design-system/theme.css`, puis les polices auto-hébergées (`@fontsource-variable/geist`, `@fontsource-variable/source-serif-4`, `@fontsource-variable/jetbrains-mono`) ; ajouter `transpilePackages: ['@covoiturage/design-system']` à `next.config`. Dans le CSS, utiliser les variables (`var(--color-accent)`), jamais une couleur écrite en dur.

**Mobile (Expo)** : le mobile est un projet npm autonome ; ses valeurs sont **générées** dans `apps/mobile/src/design/tokens.generated.ts`. Après toute modification des tokens :

```bash
pnpm --filter @covoiturage/design-system sync:mobile
```

## Modifier le design system

1. Modifier `src/tokens.ts` (ou `motion.ts`, `maps.ts`…) **et** `src/theme.css` (les deux sont vérifiés par `test/css-parity.test.ts`).
2. Lancer `pnpm --filter @covoiturage/design-system sync:mobile`.
3. Lancer `pnpm --filter @covoiturage/design-system test` : parité CSS/tokens, contrastes AA, aucune régression par rapport aux trois sources, mobile à jour, aucune couleur en dur dans les applications.
4. Ne jamais supprimer un token : le déprécier dans `src/legacy.ts` si nécessaire.

## Règles à retenir

Fond rosé très clair, surfaces blanches à fine bordure, un seul accent bleu (`#004686`), orange brique pour l'attention, rouge pour l'erreur, bordure fine plutôt qu'ombre (seule l'ombre `header` est permise par défaut), titres Geist gras, corps Source Serif 4, chiffres Geist tabulaires, étiquettes `eyebrow` en majuscules espacées, statut = couleur **et** libellé, champs avec libellé visible, cibles tactiles de 44 px (web) et 48 dp (natif), révélation au défilement réservée aux pages éditoriales et coupée avec `prefers-reduced-motion`.
