# School Dance Show — site en motion design

Maquette fonctionnelle, **contenu provisoire** : aucune information réelle sur l'événement n'a pu être lue sur Instagram / Facebook (accès bloqué depuis l'environnement de développement). Rien n'a été inventé : tout texte souligné en pointillés rose dans la page (classe `ph`) est un exemple à remplacer.

## Ouvrir

Ouvrir `index.html` dans un navigateur (aucun build requis). Pour régénérer les tokens après modification de `theme.json` :

```bash
node sites/school-dance-show/build-tokens.js
```

Le script écrit `tokens.css`, `tokens.json` (import Figma) et `contrastes.md`, et échoue si un contraste WCAG est insuffisant.

## Thème (sur mesure, proche de « nuit-neon »)

| Rôle | Valeur |
|---|---|
| bg-deep / mid / glow | `#0F0724` / `#2B0F5E` / `#7A2BD6` |
| text | `#F6EEFF` |
| accent-1 (jaune soleil) | `#FFD23F` |
| accent-2 (rose) | `#FF5C9A` |
| CTA | `#FF5A1F`, texte `#0F0724` |
| Polices | Unbounded 800 (titres), Manrope (corps) |
| Motion | expressive : titres « tumble », marquee, spotlight, danseur épinglé |

Contrastes : voir `contrastes.md` (tous validés).

## Signatures de motion

1. **Danseur procédural** : silhouette SVG générée en code (aucun asset), qui danse en boucle dans le hero et suit le scroll dans la section épinglée « Les 5 temps du show ».
2. **Marquee** incliné (deux bandeaux, sens opposés).
3. **Spotlight** qui suit la souris, loader avec pourcentage, égaliseur animé.
4. `prefers-reduced-motion` respecté (animations coupées, section épinglée à plat).

## À renseigner (dans `index.html`)

- Date et lieu : pills du hero, bande du footer, FAQ. Pour activer le compte à rebours : `<span id="countdown" data-date="2027-01-15T18:00:00">` (le bloc est masqué tant que `data-date` est vide).
- Lien de billetterie : remplacer `href="#billetterie"` des boutons (CTA flottant, hero, footer, 3 tarifs) et les prix « — FCFA ».
- Écoles en lice (section `#ecoles`), programme réel (section `#programme`), textes de présentation et FAQ.
- Pastilles de style de danse du marquee.
- Liens Instagram `@school__dance__show` et Facebook (footer) : les rendre cliquables une fois vérifiés.

## Assets à fournir (aucun n'est repris d'une autre marque)

- Logo officiel de School Dance Show (remplace le monogramme « SDS »).
- Affiches et photos des éditions passées (galerie, hero).
- Logos des écoles participantes.
- Optionnel : portraits ou photos détourées des danseurs, vidéo courte du hero.

Si l'identité visuelle officielle diffère (couleurs, logo), modifier `theme.json` puis relancer `build-tokens.js` : le site se recolore sans toucher au code.
