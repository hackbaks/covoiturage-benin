Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 15', title: 'Grilles de notation des prestataires', subtitle: 'Développement, agrégateur SMS, assureur — Plateforme de partage de trajets, Bénin', conf: 'Document interne — à remplir pour chaque prestataire consulté', header: 'Grilles de notation des prestataires', toc: false });
add(h1('1.', 'Principe'));
add(p('Chaque prestataire consulté est noté **sur les mêmes critères**, avec les mêmes poids, par au moins **deux personnes** indépendantes. On ne compare pas seulement les prix : on compare le périmètre, les livrables, la sécurité et la propriété du code. Un prestataire qui déclenche un **critère éliminatoire** est écarté, quelle que soit sa note.'));
add(h2('1.1', 'Échelle de notation'));
add(table([1200, 7826], ['Note', 'Signification'], [['0', 'Absent ou inacceptable'], ['1', 'Très insuffisant'], ['2', 'Insuffisant'], ['3', 'Acceptable'], ['4', 'Bon'], ['5', 'Excellent, preuve à l’appui']], { aligns: ['center', 'left'] }));
add(caption('Tableau', 'Échelle de 0 à 5. Toute note de 4 ou 5 doit s’appuyer sur une preuve (référence, démonstration, document).'));
add(h2('1.2', 'Calcul'));
add(p('**Note pondérée** = somme des (note × poids) ÷ 100, soit une note sur 5. Exemple : notes 4 et 3 avec les poids 15 et 10 donnent (4 × 15 + 3 × 10) ÷ 100 = 0,9 pour ces deux critères. La somme sur l’ensemble des critères donne la note finale sur 5. **Seuil de retenue proposé : 3,5 sur 5.**'));
add(h1('2.', 'Prestataire de développement'));
add(h2('2.1', 'Critères éliminatoires'));
add(bullet('Refus de céder la propriété intellectuelle du code et des designs à la société.'));
add(bullet('Refus de déposer le code dans un dépôt appartenant à la société dès le premier jour.'));
add(bullet('Refus d’ouvrir les comptes (hébergement, boutiques d’applications, services tiers) au nom de la société.'));
add(bullet('Demande de paiement intégral avant livraison.'));
add(h2('2.2', 'Grille'));
add(table([3300, 900, 1500, 1500, 1826], ['Critère', 'Poids', 'Prestataire A', 'Prestataire B', 'Prestataire C'], [
  ['Compréhension du produit et du matching', '15', ' ', ' ', ' '],
  ['Compétence mobile', '15', ' ', ' ', ' '],
  ['Backend et architecture', '15', ' ', ' ', ' '],
  ['Qualité UX/UI', '10', ' ', ' ', ' '],
  ['Sécurité et protection des données', '10', ' ', ' ', ' '],
  ['Qualité des tests et de la recette', '10', ' ', ' ', ' '],
  ['Références et expérience', '10', ' ', ' ', ' '],
  ['Prix et transparence du devis', '10', ' ', ' ', ' '],
  ['Maintenance et accompagnement', '5', ' ', ' ', ' '],
  ['**Total** (note pondérée sur 5)', '100', ' ', ' ', ' '],
], { aligns: ['left', 'center', 'center', 'center', 'center'] }));
add(caption('Tableau', 'Grille développement (poids issus du cahier de devis).'));
add(h1('3.', 'Agrégateur SMS'));
add(h2('3.1', 'Critères éliminatoires'));
add(bullet('Taux de livraison inférieur à 90 % vers les deux principaux opérateurs lors de l’essai de 50 messages.'));
add(bullet('Impossibilité de nous fournir des rapports de livraison.'));
add(bullet('Conditions contraires à la protection des données (réutilisation du contenu des messages).'));
add(h2('3.2', 'Grille'));
add(table([3300, 900, 1500, 1500, 1826], ['Critère', 'Poids', 'Fournisseur A', 'Fournisseur B', 'Fournisseur C'], [
  ['Délivrabilité réelle (essai de 50 SMS)', '30', ' ', ' ', ' '],
  ['Prix par SMS et frais fixes', '20', ' ', ' ', ' '],
  ['API documentée, stabilité, rapports de livraison', '15', ' ', ' ', ' '],
  ['Conformité aux règles des opérateurs et à la protection des données', '15', ' ', ' ', ' '],
  ['Identifiant d’expéditeur personnalisé accepté', '10', ' ', ' ', ' '],
  ['Support et réactivité', '10', ' ', ' ', ' '],
  ['**Total** (note pondérée sur 5)', '100', ' ', ' ', ' '],
], { aligns: ['left', 'center', 'center', 'center', 'center'] }));
add(caption('Tableau', 'Grille SMS. Un second agrégateur de secours est recommandé (document 13).'));
add(h1('4.', 'Assureur ou courtier'));
add(h2('4.1', 'Critères éliminatoires'));
add(bullet('Refus de couvrir les passagers d’un trajet partagé avec participation aux frais, sans alternative.'));
add(bullet('Exclusion générale du covoiturage dans les conditions du contrat.'));
add(h2('4.2', 'Grille'));
add(table([3300, 900, 1500, 1500, 1826], ['Critère', 'Poids', 'Assureur A', 'Assureur B', 'Assureur C'], [
  ['Étendue réelle des garanties (dommages corporels aux passagers)', '30', ' ', ' ', ' '],
  ['Exclusions et franchises acceptables', '20', ' ', ' ', ' '],
  ['Plafonds par sinistre', '15', ' ', ' ', ' '],
  ['Coût par trajet ou par utilisateur actif', '15', ' ', ' ', ' '],
  ['Réputation de règlement des sinistres', '10', ' ', ' ', ' '],
  ['Simplicité de la déclaration et des preuves exigées', '10', ' ', ' ', ' '],
  ['**Total** (note pondérée sur 5)', '100', ' ', ' ', ' '],
], { aligns: ['left', 'center', 'center', 'center', 'center'] }));
add(caption('Tableau', 'Grille assurance (poids proposés, à ajuster avec le courtier).'));
add(h1('5.', 'Décision'));
add(table([3000, 3000, 3026], ['Prestataire retenu', 'Note finale', 'Motif de la décision'], [[' ', ' ', ' ']]));
add(table([3000, 3000, 3026], ['Évaluateur 1 (nom, date)', 'Évaluateur 2 (nom, date)', 'Décision de la direction'], [[' ', ' ', ' ']]));
add(caption('Tableau', 'Décision. Conserver les grilles remplies avec les offres reçues.'));
