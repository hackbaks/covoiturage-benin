---
description: Règles du design system unique (palette et style des maquettes Figma de l'étape 8) pour le back-office, le mobile et le package
paths:
  - "apps/admin/src/**"
  - "apps/mobile/app/**"
  - "apps/mobile/src/**"
  - "packages/design-system/**"
---

# Design system — règles

Source unique : `packages/design-system`. Référence : palette et style issus des maquettes Figma de l'étape 8. Spécification : `docs/design-system/DESIGN_SYSTEM.md`.

## À faire

- Web : utiliser les variables CSS (`var(--color-accent)`, `var(--space-4)`, `var(--radius-control)`, `var(--text-body-sm)`…). Mobile : `useTheme()`, `space`, `radius`, `cardRadius`, `MIN_TOUCH`, composants de `src/ui/kit.tsx`.
- Typographie : corps en Source Serif 4, titres en Geist gras, chiffres et montants en Geist à chiffres tabulaires (`.ds-numeric`), étiquettes en `.ds-eyebrow`. Sur fond `accentWarmSoft`, texte `onAccentWarmSoft` ; sur `errorSoft`, texte `onErrorSoft`.
- Texte mobile : importer `Text` depuis `src/ui/Text` (police du design system), jamais celui de `react-native`.
- Un statut = une teinte de statut **et** un libellé (`status.ts`). Un champ = un libellé visible (le placeholder ne le remplace pas), bordure `borderControl`.
- Cibles tactiles : 44 px web, 48 dp natif. Focus clavier visible. Texte courant au moins 4,5:1.
- Révélation au défilement (`Reveal`) uniquement sur les pages éditoriales, jamais sur réservation, OTP, participation, sécurité, urgence, administration.

## À ne pas faire

- Écrire une couleur hexadécimale, `rgb()`, un nom de police (Inter, Roboto, Arial…) ou un rayon supérieur à 8 px dans `apps/*`.
- Réintroduire un thème sombre, un vert d'action, des dégradés, des effets verre ou flou, des ombres sur les cartes (seule l'ombre `header`, réservée à l'en-tête et à la barre d'onglets, est autorisée par défaut).
- Mettre des titres en majuscules : les majuscules sont réservées au rôle `eyebrow` (10–11 px, interlettrage 0,06 à 0,12 em, texte discret).
- Utiliser `accentWarmVivid` (orange vif décoratif) pour du texte.
- Supprimer ou renommer un token : le déprécier dans `packages/design-system/src/legacy.ts`.
- Modifier `apps/mobile/src/design/tokens.generated.ts` à la main (fichier généré par `sync:mobile`).
- Ajouter une dépendance d'animation ou de composants sans besoin démontré.

## Quand on touche aux tokens

1. Modifier `src/tokens.ts` (ou `motion.ts`, `maps.ts`, `status.ts`) **et** `src/theme.css`.
2. `pnpm --filter @covoiturage/design-system sync:mobile`.
3. `pnpm --filter @covoiturage/design-system test` (parité CSS, contrastes AA, aucune régression, mobile à jour, aucune valeur en dur).
4. Recalculer le contraste de toute nouvelle paire texte/fond.
