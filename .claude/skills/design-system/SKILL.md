---
name: design-system
description: Utiliser, étendre ou vérifier le design system unique de Covoiturage Bénin (palette et style des maquettes Figma de l'étape 8). À invoquer pour créer ou modifier une interface, ajouter un token ou un composant, corriger une couleur, une police ou un contraste, ou auditer l'interface du back-office ou de l'application mobile.
---

# Design system Covoiturage Bénin

Source unique : `packages/design-system`. Référence visuelle : palette et style issus des maquettes Figma de l'étape 8 (fond rosé `#FDF8F7`, encre `#1C1B1B`, accent bleu `#004686`, orange brique `#A14000`, titres Geist gras, corps Source Serif 4, étiquettes « eyebrow » en majuscules espacées, ombre `header` seule).
Lire d'abord `docs/design-system/DESIGN_SYSTEM.md` (règles) et, en cas de doute sur une valeur, `docs/design-system/FUSION.md` (pourquoi elle a cette valeur).

## Créer ou modifier une interface

1. Choisir les **rôles** de couleur (`bg`, `surface`, `text`, `accent`, `status.*`), jamais une teinte.
2. Web : variables CSS de `theme.css`. Mobile : `useTheme()` et composants de `apps/mobile/src/ui/kit.tsx` (`Button`, `TextField`, `Badge`, `Banner`, `Card`, `Chips`).
3. Prévoir les états : chargement, vide, erreur réseau, permission refusée, service indisponible, désactivé, focus.
4. Vérifier : libellés visibles et accessibles, cibles de 44 px / 48 dp, contraste, statut avec libellé.
5. Lancer `/design-check`.

## Ajouter ou changer un token

1. `packages/design-system/src/tokens.ts` (ou `motion.ts`, `maps.ts`, `status.ts`) **et** `src/theme.css` avec la même valeur.
2. Si c'est une variable CSS nouvelle : l'ajouter aussi au test `test/css-parity.test.ts`.
3. `pnpm --filter @covoiturage/design-system sync:mobile`.
4. `pnpm --filter @covoiturage/design-system test`.
5. Pour une nouvelle paire texte/fond : ajouter son contraste à `test/contrast.test.ts` (seuil 4,5:1 pour le texte, 3:1 pour les éléments d'interface).
6. Ne jamais supprimer un token existant : le conserver et, si besoin, l'indiquer comme déprécié dans `src/legacy.ts`.

## Ajouter un composant

- Son nom et ses variantes vont dans `src/components.ts` (contrat commun web et mobile) ; le rendu reste propre à chaque plateforme.
- Un état n'est jamais porté par la couleur seule. Aucune ombre par défaut. Rayon : 0 pour une carte, 4 px pour un contrôle, 8 px au plus pour un panneau.
- Pas de révélation au défilement sur les écrans transactionnels.

## Aperçu visuel

Ouvrir `packages/design-system/preview.html` dans un navigateur ; pour une capture : Edge en mode sans fenêtre avec `--screenshot`.

## Pièges connus

- `#A8A59B` ne suffit pas comme bordure de champ (2,4:1) : utiliser `borderControl` (`#878580`, 3,59:1).
- `textDisabled` (`#878580`) est réservé aux états désactivés.
- `accentWarm` est un accent éditorial rare, jamais un statut.
- Le fichier `apps/mobile/src/design/tokens.generated.ts` est généré : ne jamais l'éditer à la main.
- Le mode sombre n'existe pas (les spécifications sont en mode clair).
