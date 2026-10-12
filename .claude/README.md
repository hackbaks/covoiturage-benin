# Configuration Claude Code du projet

| Fichier | Rôle |
|---|---|
| `CLAUDE.md` | Contexte du projet, commandes, règle d'or du design system |
| `rules/design-system.md` | Règles à respecter dans `apps/admin`, `apps/mobile` et `packages/design-system` (chargées selon les fichiers ouverts) |
| `skills/design-system/SKILL.md` | Savoir-faire : créer une interface, ajouter un token ou un composant, pièges connus |
| `commands/design-check.md` | Commande `/design-check` : tests, types, valeurs en dur, mobile à jour |
| `agents/design-system-reviewer.md` | Agent de relecture (lecture seule) à lancer avant un commit d'interface |
| `hooks/design-guard.mjs` | Après chaque écriture : refuse une couleur ou police en dur, rappelle de resynchroniser le mobile après un changement de token |
| `settings.json` | Branche le garde-fou et autorise les quatre commandes du design system |
| `settings.local.json` (ignoré) | Réglages personnels |
| `rules/ecc/` (ignoré) | Règles générales installées par le plugin ECC |
