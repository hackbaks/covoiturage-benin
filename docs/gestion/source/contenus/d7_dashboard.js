Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 16', title: 'Tableau de bord de suivi du pilote', subtitle: 'Indicateurs, définitions, seuils et feuille de saisie — Plateforme de partage de trajets, Bénin', conf: 'Document interne — revue hebdomadaire', header: 'Tableau de bord de suivi du pilote', toc: false });
const blank = (n) => Array.from({ length: n }, () => ' ');
const weekRows = (names) => names.map((n) => [n, ...blank(6)]);
const kpis = ['Taux de matching', 'Taux de demande', 'Taux d’acceptation', 'Taux d’annulation', 'Taux de réalisation', 'Utilisateurs actifs', 'Trajets publiés', 'Alertes d’urgence', 'Délai 1er appel (min)', 'Signalements ouverts', 'Incidents données', 'Coût du mois (FCFA)'];
add(h1('1.', 'Objet et rythme'));
add(p('Ce tableau de bord dit si le pilote **fonctionne** : les gens se retrouvent-ils, les trajets se font-ils, en sécurité, et l’équipe tient-elle ses délais ? Les indicateurs sont lus **chaque lundi** dans la page « Tableau de bord » du back-office (période choisie en jours) et reportés dans la feuille de saisie (§ 5). Une réunion de 30 minutes décide des actions. Les objectifs sont **des repères de planification à ajuster après quatre semaines de données**.'));
add(h1('2.', 'Indicateurs d’usage'));
add(table([2000, 3300, 1900, 1826], ['Indicateur', 'Définition', 'Objectif du pilote', 'Seuil d’alerte'], [
  ['Taux de matching', 'Recherches avec au moins un résultat ÷ recherches', '≥ 50 %', '< 30 %'],
  ['Taux de demande', 'Demandes de place ÷ recherches avec résultat', '≥ 15 %', '< 8 %'],
  ['Taux d’acceptation', 'Acceptées ÷ (acceptées + refusées + expirées)', '≥ 70 %', '< 50 %'],
  ['Taux d’annulation', 'Réservations annulées ÷ demandes', '≤ 20 %', '> 30 %'],
  ['Taux de réalisation', 'Trajets effectués ÷ réservations acceptées dont le départ est passé', '≥ 80 %', '< 65 %'],
  ['Utilisateurs actifs', 'Personnes distinctes connectées sur la période', '≥ 120 sur 200 inscrits', '< 60'],
  ['Conducteurs vérifiés', 'Conducteurs au statut vérifié et non suspendus', '30 à 50', '< 15'],
  ['Trajets publiés', 'Trajets créés sur la période', '300 à 500 par mois', '< 150 par mois'],
]));
add(caption('Tableau', 'Indicateurs d’usage. Un taux sans dénominateur s’affiche « pas de données » et non zéro.'));
add(h1('3.', 'Indicateurs de sécurité et de conformité'));
add(table([2700, 3000, 1800, 1526], ['Indicateur', 'Source', 'Objectif', 'Seuil d’alerte'], [
  ['Alertes d’urgence non traitées', 'Back-office, page « Urgences »', '0 en fin de journée', '≥ 1 de plus de 30 min'],
  ['Délai du premier appel sur alerte', 'Notes de traitement', '≤ 5 min', '> 15 min'],
  ['Signalements ouverts', 'Back-office, page « Signalements »', '≤ 5', '> 15'],
  ['Âge du plus ancien signalement', 'Back-office', '≤ 48 h', '> 7 jours'],
  ['Dossiers conducteurs à vérifier', 'Back-office, page « Dossiers conducteurs »', '≤ 5', '> 10'],
  ['Délai de traitement d’un dossier', 'Dates de dépôt et de décision', '≤ 48 h', '> 5 jours'],
  ['Alertes d’abus ouvertes', 'Back-office, page « Comportements »', '≤ 3', '> 10'],
  ['Incidents de sécurité des données', 'Registre (document 11)', '0', '≥ 1 de gravité 3 ou 4'],
  ['Demandes de personnes (accès, suppression) en retard', 'Registre des demandes', '0 au-delà de 30 jours', '≥ 1'],
  ['Purge de conservation exécutée', 'Journal de l’API (ligne « Purge »)', 'Chaque nuit', 'Manquée 2 nuits de suite'],
]));
add(caption('Tableau', 'Indicateurs de sécurité et de conformité. Les pages citées sont celles du back-office.'));
add(h1('4.', 'Indicateurs de coût'));
add(table([3000, 3500, 2526], ['Indicateur', 'Définition', 'Repère'], [
  ['Coût mensuel réel', 'Somme des factures (hébergement, SMS, cartographie, stockage, outils)', 'Comparer au budget du document 6 (490 000 à 1 030 000 FCFA)'],
  ['Coût SMS par utilisateur actif', 'Facture SMS ÷ utilisateurs actifs', 'Alerte si > 600 FCFA'],
  ['Coût de cartographie par recherche', 'Facture cartographie ÷ recherches', 'Alerte si hausse de 50 % en un mois'],
]));
add(caption('Tableau', 'Indicateurs de coût (repères en hypothèse).'));
add(h1('5.', 'Feuille de saisie hebdomadaire'));
add(p('Reporter chaque lundi les valeurs de la semaine écoulée. En cas de dépassement du seuil d’alerte, inscrire l’action décidée en dessous.', { keepNext: true }));
add(table([2400, 1100, 1100, 1100, 1100, 1100, 1126], ['Indicateur', 'S1', 'S2', 'S3', 'S4', 'S5', 'S6'], weekRows(kpis)));
add(caption('Tableau', 'Semaines 1 à 6.'));
add(table([2400, 1100, 1100, 1100, 1100, 1100, 1126], ['Indicateur', 'S7', 'S8', 'S9', 'S10', 'S11', 'S12'], weekRows(kpis)));
add(caption('Tableau', 'Semaines 7 à 12.'));
add(h1('6.', 'Décision en fin de pilote'));
add(table([3000, 6026], ['Résultat', 'Décision'], [
  ['Objectifs d’usage atteints, aucun incident grave, délais tenus', 'Poursuivre et préparer un second corridor'],
  ['Usage faible mais sécurité maîtrisée', 'Ajuster (recrutement, horaires, points de rencontre) et prolonger de 4 semaines'],
  ['Incident grave de sécurité ou alertes mal traitées', 'Suspendre l’ouverture, analyser, corriger avant toute reprise'],
  ['Avis juridique ou assurance remis en cause', 'Suspendre le service jusqu’à régularisation'],
]));
add(caption('Tableau', 'Règles de décision.'));
