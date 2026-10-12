---
description: Vérifier le design system (tests, types, valeurs en dur, mobile à jour) et résumer les écarts
allowed-tools: Bash(pnpm --filter @covoiturage/design-system test), Bash(pnpm --filter @covoiturage/design-system typecheck), Bash(pnpm --filter @covoiturage/design-system check:mobile), Grep, Read
---

Vérifier l'état du design system unique et rendre un compte rendu court.

1. Lancer `pnpm --filter @covoiturage/design-system test` : parité entre `theme.css` et `tokens.ts`, contrastes AA, aucune régression par rapport aux trois spécifications d'origine, fichier mobile à jour, aucune couleur ni police en dur dans `apps/admin` et `apps/mobile`.
2. Lancer `pnpm --filter @covoiturage/design-system typecheck`.
3. Lancer `pnpm --filter @covoiturage/design-system check:mobile`. En cas d'écart, **ne pas corriger sans demander** : expliquer qu'il faut lancer `sync:mobile`.
4. Rechercher, dans `apps/admin/src` et `apps/mobile/{app,src}` (hors tests et fichier généré), les couleurs hexadécimales, les `rgb(`, les rayons supérieurs à 8 px, les polices étrangères (Inter, Roboto, Arial) et les `Text` importés de `react-native` à la place du composant `Text` du design system.
5. Résumer : ce qui passe, ce qui échoue (fichier:ligne), la correction proposée. Ne rien modifier.
