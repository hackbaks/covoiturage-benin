meta.letter = true; meta.title = 'Lettre aux assureurs';
const r = (t) => p(t, { align: AlignmentType.LEFT, after: 20 });
add(r('**[Nom de la société — en cours de création]**'));
add(r('[Adresse] — [Ville], Bénin'));
add(r('[Adresse électronique] — [Téléphone]'));
add(p('[Ville], le [date]', { align: AlignmentType.LEFT, before: 200, after: 200 }));
add(r('À l’attention de [Nom du responsable]'));
add(r('[Compagnie d’assurance ou cabinet de courtage]'));
add(p('[Adresse]', { align: AlignmentType.LEFT, after: 240 }));
add(p('**Objet : demande de proposition d’assurance — responsabilité professionnelle et couverture des passagers d’une plateforme de partage de trajets**', { align: AlignmentType.LEFT, after: 200 }));
add(p('Madame, Monsieur,'));
add(p('Nous préparons le lancement d’une plateforme numérique de mise en relation entre particuliers pour le **partage de trajets avec participation aux frais**, sur le corridor Porto-Novo – Cotonou. La plateforme n’exerce pas d’activité de transport : le conducteur effectue un trajet qu’il avait prévu, et nous vérifions son identité, son permis et les documents de son véhicule.'));
add(p('**Nous n’ouvrirons pas le service au public sans une réponse écrite d’un assureur sur la couverture des passagers.** Nous vous sollicitons pour obtenir des propositions chiffrées sur les points suivants :', { keepNext: true }));
add(num('la couverture des passagers par l’assurance automobile du conducteur, et l’extension éventuelle nécessaire pour un trajet partagé avec participation aux frais ;'));
add(num('une assurance de **responsabilité civile professionnelle** pour la société éditrice de la plateforme (plafonds, franchises, exclusions) ;'));
add(num('une garantie complémentaire « passagers », par trajet ou par utilisateur actif ;'));
add(num('les exclusions qui pourraient priver un passager de couverture, les preuves exigées et la procédure de déclaration de sinistre.'));
add(p('**Volumes prévus pour le pilote** (hypothèses de planification, non des mesures) :', { keepNext: true, align: AlignmentType.LEFT }));
add(table([4600, 4426], ['Grandeur', 'Valeur'], [
  ['Utilisateurs actifs', '200'],
  ['Conducteurs vérifiés', '30 à 50'],
  ['Trajets publiés par mois', '300 à 500'],
  ['Passagers par trajet', '1 à 2'],
  ['Distance moyenne', '≈ 35 km'],
]));
add(p('Pourriez-vous nous adresser, **sous quatre semaines**, une proposition chiffrée par option, accompagnée des conditions générales, des exclusions, des plafonds par sinistre, des délais de déclaration et de règlement, et nous indiquer les informations complémentaires dont vous auriez besoin ? Nous consultons plusieurs assureurs ou courtiers afin de comparer les garanties, et nous restons disponibles pour un entretien.', { before: 160 }));
add(p('Les documents joints sont confidentiels et ne contiennent aucune donnée d’utilisateur réel.'));
add(p('Nous vous prions d’agréer, Madame, Monsieur, l’expression de nos salutations distinguées.', { before: 60 }));
add(p('[Nom, fonction]', { align: AlignmentType.LEFT, before: 240, after: 20, keepNext: true }));
add(p('Pour [Nom de la société]', { align: AlignmentType.LEFT }));
add(p('**Pièces jointes :**', { align: AlignmentType.LEFT, before: 120, after: 40, keepNext: true }));
add(bullet('Dossier de consultation (14 pages), notamment le § 6 « Assurance » et les questions 17 à 22.'));
add(bullet('Document 5 du dossier de gestion : cahier des charges de consultation des assureurs.'));
add(bullet('Description des contrôles : vérification des documents, suspension, historique horodaté, registre des alertes.'));
