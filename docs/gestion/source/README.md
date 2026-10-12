# Sources des documents PDF

Chaque PDF de `docs/gestion/` est produit à partir d'un fichier de contenu JavaScript (dossier `contenus/`) par `html_build.js` (mise en page noir et blanc de type rapport), puis imprimé par Edge ou Chrome. `generer.sh` enchaîne les étapes et calcule les numéros de page de la table des matières.

Pour modifier un document : éditer son fichier de contenu, puis relancer `generer.sh`. Éviter les séquences `\n` dans les chaînes (utiliser un tableau de paragraphes).
