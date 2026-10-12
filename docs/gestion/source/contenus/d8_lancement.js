Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 17', title: 'Plan de lancement du pilote', subtitle: 'Portes, dates et responsables — du 19 octobre 2026 au 18 janvier 2027 — Plateforme de partage de trajets, Bénin', conf: 'Document de pilotage — à réviser chaque semaine', header: 'Plan de lancement du pilote', toc: true });

// ---- calendrier : 14 semaines commençant le lundi 19/10/2026 ----
const weekStarts = ['2026-10-19', '2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'];
const wk = (d) => { let i = 0; weekStarts.forEach((s, k) => { if (d >= s) i = k; }); return i; };
const fr = (d) => d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4);

// responsables : D direction, RD référent données, RT responsable technique, RE exploitation, RF finance
const tasks = [
  ['Préalable', 'Désigner les 5 responsables ; confirmer le financement du besoin (8 à 15 M FCFA)', 'D', '2026-10-19', '2026-10-23'],
  ['Société', 'Créer la société (statuts, capital, immatriculation, numéro fiscal)', 'D', '2026-10-19', '2026-11-06'],
  ['Société', 'Ouvrir le compte bancaire professionnel', 'RF', '2026-11-09', '2026-11-13'],
  ['P1 Juridique', 'Envoyer la lettre et le dossier à l’avocat', 'D', '2026-10-26', '2026-10-26'],
  ['P1 Juridique', 'Recevoir la note juridique (Q1 à Q10)', 'D', '2026-10-26', '2026-11-16'],
  ['P1 Juridique', 'Recevoir la position sur les données (Q11 à Q16)', 'RD', '2026-10-26', '2026-11-23'],
  ['P1 Juridique', 'Recevoir les textes relus ; décider modèle de participation et plafond', 'D', '2026-11-23', '2026-12-07'],
  ['P2 Assurance', 'Envoyer la lettre et le dossier à trois assureurs ou courtiers', 'D', '2026-10-26', '2026-10-26'],
  ['P2 Assurance', 'Recevoir les propositions chiffrées', 'RF', '2026-10-26', '2026-11-23'],
  ['P2 Assurance', 'Comparer (document 15), choisir, souscrire', 'D', '2026-11-23', '2026-12-18'],
  ['P2 Assurance', 'Obtenir l’attestation écrite de couverture des passagers', 'D', '2026-12-14', '2026-12-18'],
  ['P3 APDP', 'Demander un rendez-vous à l’APDP', 'RD', '2026-10-26', '2026-10-30'],
  ['P3 APDP', 'Finaliser registre, politique de conservation et textes (documents 3, 4, 10)', 'RD', '2026-11-23', '2026-12-04'],
  ['P3 APDP', 'Déposer la déclaration ou la demande d’autorisation', 'RD', '2026-12-07', '2026-12-11'],
  ['P3 APDP', 'Obtenir le récépissé ou l’autorisation (délai à confirmer)', 'RD', '2026-12-14', '2027-01-08'],
  ['P4 Socle technique', 'Ouvrir domaine, hébergeur, stockage, cartographie, Expo', 'RT', '2026-11-09', '2026-11-20'],
  ['P4 Socle technique', 'Déployer la préproduction ; dérouler la liste de contrôle', 'RT', '2026-11-30', '2026-12-11'],
  ['P4 Socle technique', 'Test de restauration, test de charge, test à blanc de l’astreinte', 'RT', '2026-12-14', '2026-12-18'],
  ['P4 Socle technique', 'Faire valider les textes (version, LEGAL_TEXTS_VALIDATED) ; publier la version de pilote', 'RT', '2026-11-30', '2026-12-18'],
  ['P5 SMS', 'Présélectionner 3 agrégateurs ; essai de 50 SMS ; noter (document 15)', 'RT', '2026-10-26', '2026-11-13'],
  ['P5 SMS', 'Signer le contrat ; intégrer et tester en préproduction', 'RT', '2026-11-16', '2026-11-27'],
  ['P5 SMS', 'Contracter un second agrégateur de secours', 'RT', '2026-11-30', '2026-12-04'],
  ['P6 Boutiques', 'Créer les comptes Google Play et Apple Developer (au nom de la société)', 'D', '2026-11-09', '2026-11-13'],
  ['P6 Boutiques', 'Obtenir la vérification de l’organisation (numéro D-U-N-S, délai à confirmer)', 'D', '2026-11-16', '2026-12-11'],
  ['P6 Boutiques', 'Construire la version de test fermé ; la soumettre aux boutiques', 'RT', '2026-12-14', '2027-01-04'],
  ['P6 Boutiques', 'Validation des boutiques et distribution aux testeurs', 'RT', '2027-01-05', '2027-01-15'],
  ['P7 Exploitation', 'Désigner l’équipe d’astreinte ; vérifier les numéros d’urgence', 'RE', '2026-11-23', '2026-12-04'],
  ['P7 Exploitation', 'Former l’équipe (vérification, astreinte, incidents)', 'RE', '2026-12-07', '2026-12-18'],
  ['P7 Exploitation', 'Recruter et vérifier les conducteurs fondateurs (objectif 10)', 'RE', '2027-01-04', '2027-01-15'],
  ['Décision', 'Réunion Go / No-Go (vendredi)', 'D', '2027-01-08', '2027-01-08'],
  ['Pilote', 'Ouverture du pilote fermé : 50 utilisateurs', 'D', '2027-01-18', '2027-01-18'],
];

add(h1('1.', 'Objet'));
add(p('Ce plan fixe, pour chaque **porte** à franchir avant l’ouverture du pilote, les tâches, les **dates** et les **responsables**. Le pilote fermé (50 puis 200 utilisateurs, corridor Porto-Novo – Cotonou) s’ouvre le **lundi 18 janvier 2027**, **si et seulement si** les portes P1 à P7 sont franchies lors de la réunion Go / No-Go du **vendredi 8 janvier 2027**. Les dates sont des cibles : plusieurs dépendent de tiers (avocat, assureurs, APDP, boutiques) dont les délais réels sont inconnus.'));
add(h1('2.', 'Responsables'));
add(table([800, 2800, 5426], ['Code', 'Rôle', 'Principales responsabilités dans ce plan'], [
  ['D', 'Direction — [à désigner]', 'Décisions, relations avec l’avocat, les assureurs et les boutiques, Go / No-Go'],
  ['RD', 'Référent protection des données — [à désigner]', 'APDP, registre, politique de conservation, incidents, demandes des personnes'],
  ['RT', 'Responsable technique — [à désigner]', 'Hébergement, déploiement, SMS, application, essais, sauvegardes'],
  ['RE', 'Responsable exploitation — [à désigner]', 'Équipe d’astreinte, vérification des conducteurs, support, recrutement'],
  ['RF', 'Responsable finance — [à désigner]', 'Budget, banque, devis des assureurs, suivi des coûts'],
]));
add(caption('Tableau', 'Les cinq rôles. Une même personne peut en tenir plusieurs, mais **jamais D et la vérification d’un même dossier**.'));
add(h1('3.', 'Les portes'));
add(table([1700, 3600, 2200, 1526], ['Porte', 'Condition de franchissement', 'Preuve attendue', 'Responsable'], [
  ['P1 Juridique', 'Note écrite de l’avocat sur la qualification et le plafond ; textes relus', 'Note signée ; textes validés', 'D'],
  ['P2 Assurance', 'Couverture des passagers confirmée par écrit', 'Attestation de l’assureur', 'D'],
  ['P3 APDP', 'Formalités accomplies', 'Récépissé ou autorisation ; numéro dans la politique', 'RD'],
  ['P4 Socle technique', 'Préproduction validée sur tout le parcours ; restauration testée', 'Liste de contrôle cochée ; rapport de test', 'RT'],
  ['P5 SMS', 'Agrégateur choisi, intégré, testé ; secours contracté', 'Contrats ; résultats de l’essai', 'RT'],
  ['P6 Boutiques', 'Application distribuable aux testeurs sur Android et iOS', 'Liens de test ; comptes à nom de la société', 'RT'],
  ['P7 Exploitation', 'Équipe d’astreinte formée ; 10 conducteurs vérifiés ; numéros d’urgence validés', 'Planning d’astreinte ; dossiers vérifiés', 'RE'],
]));
add(caption('Tableau', 'Conditions des sept portes. Une seule porte non franchie suffit à reporter l’ouverture.'));
add(h1('4.', 'Calendrier détaillé'));
add(table([1500, 4000, 700, 1400, 1426], ['Porte', 'Tâche', 'Resp.', 'Début', 'Fin'], tasks.map((t) => [t[0], t[1], t[2], fr(t[3]), fr(t[4])])));
add(caption('Tableau', 'Tâches, responsables et dates (format jour/mois/année).'));
add(h1('5.', 'Diagramme du calendrier'));
add(p('Chaque colonne est une semaine ; le numéro 1 correspond à la semaine du lundi 19/10/2026, le numéro 14 à celle du lundi 18/01/2027. Un carré noir marque une semaine d’activité.', { keepNext: true }));
const gHead = ['Tâche', ...weekStarts.map((_, i) => String(i + 1))];
const gRows = tasks.map((t) => { const a = wk(t[3]), b = wk(t[4]); const lab = t[1].split(' ; ')[0].split(' (')[0]; return [t[0].split(' ')[0] + ' — ' + (lab.length > 50 ? lab.slice(0, 48) + '…' : lab), ...weekStarts.map((_, i) => (i >= a && i <= b ? '■' : ' '))]; });
add(table([4200, ...weekStarts.map(() => 344)], gHead, gRows, { aligns: ['left', ...weekStarts.map(() => 'center')] }));
add(caption('Tableau', 'Diagramme des semaines. Semaines : 1 = 19/10, 2 = 26/10, 3 = 02/11, 4 = 09/11, 5 = 16/11, 6 = 23/11, 7 = 30/11, 8 = 07/12, 9 = 14/12, 10 = 21/12, 11 = 28/12, 12 = 04/01, 13 = 11/01, 14 = 18/01.'));
add(h1('6.', 'Dépendances critiques'));
add(bullet('La **société** doit exister (6 novembre) avant l’ouverture des comptes des boutiques, du compte bancaire et des contrats.'));
add(bullet('La **note juridique** (16 novembre) conditionne le plafond de participation, les textes, la déclaration à l’APDP et la déclaration à l’assureur.'));
add(bullet('Les **textes relus** (30 novembre) conditionnent l’intégration de l’acceptation dans l’application.'));
add(bullet('Le **numéro D-U-N-S** et la vérification de l’organisation par Apple peuvent prendre plusieurs semaines : lancer la demande dès la création de la société.'));
add(bullet('Le **délai de l’APDP** est inconnu ; la date du 8 janvier 2027 est une hypothèse. Sans récépissé, le pilote ne s’ouvre pas.'));
add(h1('7.', 'Risques et parades'));
add(table([2800, 3500, 2726], ['Risque', 'Parade', 'Responsable'], [
  ['L’avocat conclut à un risque de requalification en transport', 'Adapter le modèle (plafond plus bas, paiement hors application, déclaration à l’autorité) ou demander une autorisation ; reporter l’ouverture', 'D'],
  ['Aucun assureur n’accepte de couvrir les passagers', 'Élargir la consultation (courtiers) ; envisager une couverture par trajet ; sinon ne pas ouvrir', 'D'],
  ['L’APDP tarde ou demande des compléments', 'Demander le rendez-vous tôt ; fournir un dossier complet ; reporter si nécessaire', 'RD'],
  ['La délivrabilité des SMS est mauvaise', 'Essai de 50 SMS avant contrat ; second agrégateur de secours', 'RT'],
  ['Apple ou Google retarde la validation', 'Déposer tôt ; commencer par un test fermé Android ; iOS en second', 'RT'],
  ['Moins de 10 conducteurs fondateurs vérifiés', 'Étendre le recrutement (employeurs, universités) ; ouvrir à moins d’utilisateurs', 'RE'],
  ['Le financement est insuffisant', 'Phaser les dépenses ; différer les options ; chercher des soutiens (document 6)', 'RF'],
  ['Les essais de préproduction révèlent des défauts importants', 'Marge de deux semaines (14 au 18 décembre puis fêtes) ; corriger avant le Go / No-Go', 'RT'],
]));
add(caption('Tableau', 'Principaux risques.'));
add(h1('8.', 'Réunion Go / No-Go du 8 janvier 2027'));
add(table([4200, 1500, 1500, 1826], ['Porte', 'Franchie', 'Non franchie', 'Preuve vue'], [
  ['P1 Juridique', '☐', '☐', '☐'], ['P2 Assurance', '☐', '☐', '☐'], ['P3 APDP', '☐', '☐', '☐'], ['P4 Socle technique', '☐', '☐', '☐'], ['P5 SMS', '☐', '☐', '☐'], ['P6 Boutiques', '☐', '☐', '☐'], ['P7 Exploitation', '☐', '☐', '☐'],
]));
add(caption('Tableau', 'Grille de décision. Décision : ouverture le 18 janvier 2027 seulement si toutes les portes sont franchies.'));
add(table([3000, 3000, 3026], ['Décision', 'Date', 'Signature de la direction'], [['☐ Go   ☐ No-Go (report au : ______)', ' ', ' ']]));
add(h1('9.', 'Après l’ouverture'));
add(table([2600, 2000, 4426], ['Étape', 'Date', 'Contenu'], [
  ['Ouverture fermée', '18/01/2027', '50 utilisateurs, dont les conducteurs fondateurs ; revue quotidienne la première semaine'],
  ['Montée à 200', 'jusqu’au 15/02/2027', 'Par vagues hebdomadaires si les indicateurs restent au vert (document 16)'],
  ['Bilan intermédiaire', '15/03/2027', 'Indicateurs, incidents, coûts, ajustements'],
  ['Bilan de fin de pilote', '12/04/2027', 'Décision : poursuivre, ajuster, étendre ou suspendre'],
]));
add(caption('Tableau', 'Jalons du pilote.'));
