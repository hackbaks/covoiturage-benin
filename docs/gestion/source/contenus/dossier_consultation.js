Object.assign(meta, { kicker: 'DOSSIER DE CONSULTATION', title: 'Qualification juridique, protection des données et assurance d’une plateforme de partage de trajets au Bénin', subtitle: 'Questions soumises à un avocat béninois et à des assureurs', conf: 'Document confidentiel destiné aux conseils consultés', header: 'Dossier de consultation — plateforme de partage de trajets, Bénin' });
add(h1('', 'Résumé'));
add(p('Ce dossier présente un projet de **plateforme numérique de partage de trajets entre particuliers au Bénin**, dont le premier corridor visé est Porto-Novo – Cotonou. Le principe est qu’un conducteur propose les places libres d’un trajet qu’il effectuait déjà et que les passagers participent aux frais ; la plateforme met en relation sans transporter.'));
add(p('Le logiciel (application mobile, interface d’administration, serveur) est réalisé et testé. **Le lancement public est conditionné à trois validations que seuls des professionnels locaux peuvent donner** : (i) la qualification juridique du service et des règles de transport applicables, (ii) les formalités de protection des données auprès de l’Autorité de protection des données à caractère personnel (APDP), (iii) une couverture d’assurance des passagers. Le présent dossier expose le service, les garde-fous déjà intégrés et les hypothèses de volume, et formule **vingt-deux questions précises** pour un avocat béninois et pour des assureurs, ainsi que la liste des pièces fournies.'));
add(p('**Mots-clés :** covoiturage ; partage de frais ; transport de personnes ; protection des données ; assurance de responsabilité ; Bénin.', { align: AlignmentType.LEFT }));
add(p('**Avertissement.** Les éléments juridiques cités proviennent de recherches en source ouverte, non d’une lecture intégrale des textes officiels ; chaque point non confirmé est signalé « à vérifier ». Ce dossier ne constitue pas un avis juridique.', { size: 20 }));

add(h1('1.', 'Contexte et objet de la consultation', { pageBreak: true }));
add(h2('1.1', 'Contexte'));
add(p('Les déplacements quotidiens entre Porto-Novo et Cotonou reposent largement sur des véhicules individuels peu remplis et sur des transports collectifs saturés [1]. Le projet vise à mieux remplir les véhicules existants en rapprochant des personnes qui font le même trajet, avec une vérification des conducteurs et des fonctions de sécurité. Le produit n’est **pas** un service de taxi ni de VTC : il ne propose pas de course à la demande et le conducteur ne tire pas de revenu du trajet.'));
add(h2('1.2', 'Objet'));
add(p('La consultation a quatre objectifs :', { keepNext: true }));
add(num('obtenir une **note écrite** sur la qualification juridique du service et sur les obligations de la plateforme et des conducteurs ;'));
add(num('déterminer les **formalités** applicables auprès de l’APDP avant toute ouverture au public ;'));
add(num('obtenir des **propositions d’assurance** couvrant les passagers et la responsabilité de la société ;'));
add(num('faire valider ou corriger les **projets de conditions d’utilisation**, de politique de confidentialité et de charte du conducteur.'));
add(h2('1.3', 'Statut du projet'));
add(table([2600, 6426], ['Élément', 'État'], [
  ['Logiciel', 'Réalisé et testé (serveur, application mobile Android/iOS, interface d’administration). Aucun utilisateur réel à ce jour'],
  ['Société', 'À créer (forme envisagée : SARL de droit OHADA)'],
  ['Pilote', 'Fermé, environ 200 utilisateurs, corridor Porto-Novo – Cotonou, non ouvert avant les validations ci-dessus'],
  ['Paiement', 'Aucun paiement intégré ; participation réglée directement entre les personnes pendant le pilote'],
  ['Assurance', 'Aucune couverture souscrite'],
]));
add(caption('Tableau', 'Statut du projet à la date du dossier.'));

add(h1('2.', 'Description du service'));
add(h2('2.1', 'Acteurs et fonctionnement'));
add(p('Trois catégories d’acteurs interviennent : le **conducteur**, le **passager** et la **plateforme**. Le parcours est le suivant : le conducteur publie un trajet qu’il va effectuer (départ, arrivée, horaire, places libres) ; un passager le trouve par recherche et demande une place ; le conducteur accepte ou refuse dans un délai affiché ; après le trajet, chacun évalue l’autre. Des fonctions de sécurité (alerte d’urgence, partage du trajet avec un proche, signalement, blocage) sont disponibles en permanence.'));
add(figure1());
add(caption('Figure', 'Relations entre les acteurs. La plateforme n’est partie ni au trajet ni au règlement entre les personnes.'));
add(h2('2.2', 'Participation aux frais'));
add(p('La plateforme calcule une participation **recommandée** à partir de la distance (valeur de départ : 50 FCFA par kilomètre, arrondie à 50 FCFA), encadrée par un plancher (300 FCFA) et un plafond (5 000 FCFA) modifiables par l’administration. Le conducteur ne peut pas dépasser le plafond du trajet. **Ces valeurs sont provisoires et doivent être fixées après l’avis juridique.**'));
add(h2('2.3', 'Vérification des conducteurs'));
add(p('Un conducteur doit fournir une pièce d’identité, un permis de conduire et les documents du véhicule, avec leurs dates d’expiration. Un opérateur humain valide ou refuse chaque dossier. Une alerte est émise avant l’expiration d’une pièce, et le conducteur est suspendu automatiquement si une pièce obligatoire expire.'));
add(h2('2.4', 'Garde-fous contre le détournement en activité de transport'));
add(table([3300, 5726], ['Mesure', 'Fonctionnement'], [
  ['Déclaration de trajet préexistant', 'Case obligatoire à chaque publication'],
  ['Limite de publication', 'Nombre maximal de trajets par conducteur sur 24 h (valeur de départ : 6)'],
  ['Détection d’abus', 'Analyse nocturne des volumes et comportements inhabituels ; alerte à un modérateur, **aucune sanction automatique**'],
  ['Plafond de participation', 'Voir 2.2'],
  ['Suspension', 'Possible à tout moment par la modération, avec motif enregistré'],
]));
add(caption('Tableau', 'Mesures techniques visant à maintenir le service dans le partage de frais.'));
add(h2('2.5', 'Sécurité des personnes'));
add(p('Un bouton d’urgence enregistre une alerte (avec la position si l’appareil la fournit) et prévient l’équipe d’astreinte ; l’application affiche aussi les numéros de secours. **Elle ne promet aucune intervention sur place** et le texte renvoyé à l’utilisateur l’invite à appeler lui-même les secours. Le partage de trajet donne à un proche un lien temporaire montrant la position du conducteur pendant le trajet.'));

add(h1('3.', 'Hypothèses de volume'));
add(p('Les volumes servent au chiffrage de l’assurance. Ils sont **des hypothèses de planification**, non des mesures.', { keepNext: true }));
add(table([4000, 2000, 3026], ['Grandeur', 'Valeur', 'Origine'], [
  ['Utilisateurs actifs du pilote', '200', 'Cahier de devis API'],
  ['Conducteurs vérifiés', '30 à 50', 'Hypothèse'],
  ['Trajets publiés par mois', '300 à 500', 'Hypothèse (≈ 10 par conducteur)'],
  ['Passagers moyens par trajet', '1 à 2', 'Hypothèse'],
  ['Distance moyenne', '≈ 35 km', 'Corridor Porto-Novo – Cotonou'],
  ['Passagers-trajets par mois', '≈ 450 à 1 000', 'Calcul : trajets × passagers'],
  ['Horizon', 'Pilote de 9 mois puis extension', 'Plan d’exploitation'],
], { aligns: [AlignmentType.LEFT, AlignmentType.CENTER, AlignmentType.LEFT] }));
add(caption('Tableau', 'Hypothèses de volume pour le pilote.'));
add(note('L’assureur est invité à demander les chiffres qu’il juge nécessaires ; une extension au-delà du corridor est possible après le pilote.'));

add(h1('4.', 'Questions juridiques (avocat béninois)', { pageBreak: true }));
add(h2('4.1', 'État des recherches'));
add(p('Les recherches en source ouverte n’ont **pas** permis d’identifier de texte béninois traitant expressément du covoiturage entre particuliers. Les éléments trouvés concernent l’Agence nationale des transports terrestres (ANaTT), chargée d’organiser et de gérer le transport routier et ferroviaire [2], et l’interdiction du transport « mixte » (personnes et marchandises dans un même véhicule) rappelée par l’ANaTT en octobre 2023 [3]. Ces éléments ne permettent pas de conclure sur le cas d’un trajet partagé avec participation aux frais ; **le point est à vérifier**.'));
add(h2('4.2', 'Questions'));
add(table([650, 1700, 6676], ['N°', 'Thème', 'Question'], [
  ['Q1', 'Qualification', 'Un particulier qui partage un trajet qu’il effectue déjà, contre une participation aux frais, exerce-t-il une activité de transport public de personnes soumise à autorisation ?'],
  ['Q2', 'Seuil', 'Existe-t-il un critère (plafond, nature des frais couverts, nombre de trajets) qui maintient l’opération hors du transport rémunéré ? Quel barème est sûr ?'],
  ['Q3', 'Plateforme', 'La mise en relation par une plateforme numérique doit-elle être déclarée, agréée ou autorisée (ANaTT, autre autorité) ?'],
  ['Q4', 'Conducteur', 'Quelles conditions s’imposent au conducteur (permis, ancienneté, carte grise, contrôle technique, déclaration à l’assureur) ?'],
  ['Q5', 'Véhicule', 'Quelles catégories de véhicules sont admissibles ? Le transport simultané de marchandises est-il à interdire expressément ?'],
  ['Q6', 'Responsabilité', 'Quelle est la responsabilité de la plateforme en cas d’accident ou d’agression ? Une clause d’exclusion est-elle opposable aux passagers ?'],
  ['Q7', 'Consommation', 'Quelles mentions d’information et quelles règles de rétractation ou d’annulation s’appliquent aux utilisateurs ?'],
  ['Q8', 'Paiement futur', 'Quelles règles (BCEAO, monnaie électronique) s’appliqueraient à un paiement intégré, et la plateforme pourrait-elle prélever des frais de service sans remettre en cause le partage de frais ?'],
  ['Q9', 'Fiscalité', 'La participation perçue par le conducteur est-elle un revenu imposable ? Les frais de service éventuels de la plateforme sont-ils soumis à TVA ?'],
  ['Q10', 'Société', 'Forme sociale, objet social et formalités recommandés pour limiter les risques de requalification [5].'],
]));
add(caption('Tableau', 'Questions juridiques soumises à l’avocat.'));
add(h2('4.3', 'Livrable attendu'));
add(p('Une **note écrite** répondant à Q1–Q10, indiquant le niveau de certitude de chaque réponse, les risques résiduels, les clauses à modifier dans les projets de textes (Annexe B) et le plafond de participation admissible.'));

add(h1('5.', 'Protection des données personnelles'));
add(h2('5.1', 'Cadre'));
add(p('Les données personnelles sont régies par le Livre V du Code du numérique (loi n° 2017-20, modifiée par la loi n° 2020-35) et contrôlées par l’APDP [4]. Selon les sources consultées, la loi pose les principes de finalité, de pertinence, de durée de conservation limitée, de sécurité et d’exercice des droits des personnes ; le régime exact des formalités (déclaration ou autorisation) et les délais de notification d’un incident sont **à vérifier** auprès de l’APDP.'));
add(h2('5.2', 'Données traitées'));
add(p('Le produit traite des données d’identification (téléphone, prénom, photo), des pièces des conducteurs (identité, permis, véhicule), des trajets et réservations, des messages courts, de la **position** (recherche de proximité, partage de trajet, alerte d’urgence) et des journaux de sécurité. Le registre complet figure en Annexe A.'));
add(h2('5.3', 'Mesures déjà en place'));
add(bullet('Codes de connexion et jetons conservés sous forme hachée ; jamais écrits en clair dans les journaux.'));
add(bullet('Documents des conducteurs en stockage privé, liens signés de courte durée, consultation réservée à des rôles précis et **journalisée**.'));
add(bullet('Coordonnées floutées (3 décimales) pour les personnes non impliquées dans un trajet ; adresse du domicile non affichée.'));
add(bullet('Suppression de compte en libre-service ; données personnelles effacées, historique conservé de façon anonyme pour les autres participants.'));
add(bullet('**Purge automatique quotidienne** des données échues selon les durées de l’Annexe A.'));
add(bullet('**Acceptation horodatée et versionnée** des conditions, de la politique de confidentialité et de la charte du conducteur : sans acceptation de la version en vigueur, la réservation, le passage en mode conducteur et la publication sont refusés.'));
add(h2('5.4', 'Questions'));
add(table([650, 1700, 6676], ['N°', 'Thème', 'Question'], [
  ['Q11', 'Formalités', 'Quels traitements exigent une déclaration, lesquels une autorisation (localisation, pièces d’identité) ? Quels délais et quels formulaires ?'],
  ['Q12', 'Durées', 'Les durées de l’Annexe A sont-elles admissibles ? Quelle durée minimale ou maximale la loi impose-t-elle pour l’historique de trajets ?'],
  ['Q13', 'Transferts', 'Hébergement, SMS, cartographie et notifications sont assurés à l’étranger : quelles garanties et quelles formalités ?'],
  ['Q14', 'Délégué', 'Un délégué à la protection des données est-il obligatoire ? Un associé peut-il tenir ce rôle ?'],
  ['Q15', 'Incident', 'Quel délai et quelle forme pour notifier l’APDP et les personnes en cas de fuite de données ?'],
  ['Q16', 'Consentement', 'Quelle preuve de consentement conserver (version du texte, date) ? Le consentement est-il la bonne base pour la position et l’alerte d’urgence ?'],
]));
add(caption('Tableau', 'Questions relatives aux données personnelles.'));

add(h1('6.', 'Assurance', { pageBreak: true }));
add(h2('6.1', 'Risques à couvrir'));
add(table([2500, 3300, 3226], ['Risque', 'Exemple', 'Assuré supposé'], [
  ['Dommages corporels aux passagers', 'Accident de la route pendant un trajet partagé', 'Conducteur (assurance automobile), complément éventuel'],
  ['Dommages matériels à des tiers', 'Collision avec un autre véhicule', 'Conducteur'],
  ['Responsabilité de la plateforme', 'Mise en cause pour défaut de vérification d’un conducteur', 'Société (responsabilité professionnelle)'],
  ['Agression ou comportement du conducteur', 'Conduite dangereuse, agression', 'À déterminer'],
  ['Atteinte aux données', 'Fuite de données de conducteurs', 'Société (cyber-risques, facultatif)'],
]));
add(caption('Tableau', 'Cartographie des risques et assurés pressentis.'));
add(h2('6.2', 'Questions'));
add(table([650, 1700, 6676], ['N°', 'Thème', 'Question'], [
  ['Q17', 'Assurance auto', 'Le contrat d’assurance automobile standard couvre-t-il les passagers d’un trajet partagé avec participation aux frais ? Sinon, quelle extension, à quel coût, avec quelles conditions de déclaration ?'],
  ['Q18', 'Responsabilité', 'Quelle couverture de responsabilité civile professionnelle pour une société éditant une plateforme de mise en relation ? Plafonds, franchises, exclusions ?'],
  ['Q19', 'Complément', 'Existe-t-il une garantie complémentaire « passagers » (par trajet ou par utilisateur actif) ? Tarification selon les volumes du Tableau 3 ?'],
  ['Q20', 'Exclusions', 'Quelles exclusions pourraient priver un passager de couverture (défaut de document, état du véhicule, alcool, trajet jugé commercial) ?'],
  ['Q21', 'Preuves', 'Quelles preuves l’assureur exige-t-il (documents vérifiés, horodatage du trajet, déclaration de trajet préexistant) et le produit peut-il les fournir ?'],
  ['Q22', 'Sinistres', 'Délais de déclaration, interlocuteur, procédure et délais de règlement observés ?'],
]));
add(caption('Tableau', 'Questions soumises aux assureurs.'));
add(h2('6.3', 'Éléments que la plateforme peut fournir'));
add(bullet('Statut de vérification de chaque conducteur et date d’expiration des pièces, avec alertes automatiques.'));
add(bullet('Historique horodaté d’un trajet : publication, demande, acceptation, annulation.'));
add(bullet('Registre des signalements et des alertes d’urgence, exportable.'));
add(h2('6.4', 'Règle de lancement'));
add(p('La société s’engage à **ne pas ouvrir le service au public sans réponse écrite d’un assureur** sur la couverture des passagers. Pendant un pilote fermé, chaque participant sera informé par écrit de l’état de la couverture et l’acceptera expressément.'));

add(h1('7.', 'Livrables, calendrier et pièces jointes'));
add(h2('7.1', 'Livrables attendus'));
add(table([3300, 2800, 2926], ['Livrable', 'Destinataire', 'Échéance proposée'], [
  ['Note juridique (Q1–Q10)', 'Avocat', '3 semaines après réception'],
  ['Position sur les formalités de données (Q11–Q16)', 'Avocat / APDP', '4 semaines'],
  ['Propositions d’assurance chiffrées (Q17–Q22)', 'Trois assureurs ou courtiers', '4 semaines'],
  ['Version relue des textes (Annexe B)', 'Avocat', '5 semaines'],
]));
add(caption('Tableau', 'Livrables et échéances proposées (à négocier).'));
add(h2('7.2', 'Pièces jointes'));
add(num('Dossier de gestion : structure juridique, qualification, données, textes, assurance (documents 1 à 5).'));
add(num('Projets de conditions d’utilisation, de politique de confidentialité et de charte du conducteur (extraits en Annexe B).'));
add(num('Description technique des contrôles : vérification des documents, suspension, journalisation, purge.'));
add(num('Hypothèses de volume (Tableau 3) et budget de la consultation (à fixer avec chaque prestataire).'));
add(h2('7.3', 'Contact'));
add(p('Société : [À COMPLÉTER]. Interlocuteur : [À COMPLÉTER]. Adresse électronique : [À COMPLÉTER]. Téléphone : [À COMPLÉTER].', { align: AlignmentType.LEFT }));

add(h1('', 'Références', { pageBreak: true }));
[
  '[1] Cahier des charges fonctionnel et technique, projet de plateforme de partage de trajets – Bénin, version de travail du 22 septembre 2026.',
  '[2] Gouvernement du Bénin, décret n° 2016-205 (attributions de l’Agence nationale des transports terrestres) : https://sgg.gouv.bj/doc/decret-2016-205/download (texte non lu en entier).',
  '[3] Gouvernement du Bénin, « Interdiction du transport mixte en République du Bénin : l’ANaTT engage des échanges avec les acteurs » : https://www.gouv.bj/article/2407/interdiction-transport-mixte-republique-benin-anatt-engage-echanges-avec-acteurs/.',
  '[4] République du Bénin, loi n° 2017-20 du 20 avril 2018 portant Code du numérique (Livre V : protection des données à caractère personnel), modifiée par la loi n° 2020-35 du 6 janvier 2021. Textes officiels à consulter sur https://sgg.gouv.bj ; résumé non officiel consulté : https://www.consentstack.io/regulations/bj-code-numerique.',
  '[5] Agence de promotion des investissements et des exportations (APIEx), guide pratique de création d’entreprise : https://monentreprise.bj/APIEX_Guide_pratique_v2_3e1993847e.pdf.',
].forEach((r) => add(p(r, { align: AlignmentType.LEFT, indent: { left: 540, hanging: 540 }, size: 21 })));

add(h1('Annexe A.', 'Registre des traitements et durées de conservation proposées', { pageBreak: true }));
add(table([1700, 2400, 1500, 1500, 1926], ['Traitement', 'Données', 'Finalité', 'Base', 'Durée'], [
  ['Compte', 'Téléphone, prénom, photo, ville, préférences', 'Identifier, sécuriser', 'Contrat', 'Durée du compte'],
  ['Codes de connexion', 'Téléphone, empreinte du code', 'Vérifier le numéro', 'Contrat', '24 h après expiration'],
  ['Sessions', 'Appareil, dates', 'Maintenir la connexion', 'Contrat', '30 jours après expiration'],
  ['Profil conducteur', 'Identité, permis, véhicule, expirations', 'Vérifier le conducteur', 'Contrat, intérêt légitime', 'Compte ; refusées : 90 jours'],
  ['Trajets et réservations', 'Itinéraire, horaires, statut', 'Mise en relation', 'Contrat', '5 ans, forme réduite (à vérifier)'],
  ['Position en direct', 'Dernière position', 'Suivi partagé', 'Consentement', '24 h'],
  ['Liens de partage', 'Empreinte du jeton', 'Partage de trajet', 'Consentement', '7 jours'],
  ['Messagerie', 'Messages courts', 'Coordination', 'Contrat', '12 mois'],
  ['Signalements', 'Motif, parties', 'Sécurité', 'Intérêt légitime', '24 mois après clôture'],
  ['Alertes d’urgence', 'Position (facultative), note', 'Sécurité des personnes', 'Intérêt vital', '12 mois après traitement'],
  ['Recherches', 'Utilisateur, nombre de résultats', 'Statistiques', 'Intérêt légitime', '90 jours'],
  ['Notifications', 'Contenu, statut', 'Informer', 'Contrat', '90 jours'],
  ['Journal d’audit', 'Acteur, action, cible', 'Traçabilité', 'Intérêt légitime', '24 mois'],
  ['Acceptations des textes', 'Document, version, date', 'Preuve de consentement', 'Contrat, intérêt légitime', 'Durée du compte, puis forme anonyme'],
]));
add(caption('Tableau', 'Registre synthétique. Les durées sont des propositions soumises à Q12.'));

add(h1('Annexe B.', 'Extraits des projets de textes à valider', { pageBreak: true }));
add(p('Les clauses suivantes sont les plus sensibles. Le texte intégral figure dans le document 4 du dossier de gestion. Les passages entre crochets dépendent des réponses aux questions ci-dessus.'));
const q = { indent: { left: 400, right: 400 } };
add(h2('B.1', 'Conditions d’utilisation – nature du service'));
add(p('« La plateforme permet à des particuliers de se mettre en relation pour partager un trajet que le conducteur effectue déjà pour son propre compte. Nous ne sommes pas transporteur, nous ne fournissons aucun service de transport et nous ne sommes pas partie au contrat de partage conclu entre conducteur et passager. »', q));
add(h2('B.2', 'Conditions d’utilisation – participation aux frais'));
add(p('« La participation demandée au passager ne peut excéder le montant maximal affiché par la plateforme [plafond fixé après avis juridique] et ne doit pas procurer de bénéfice au conducteur. »', q));
add(h2('B.3', 'Conditions d’utilisation – sécurité'));
add(p('« Un bouton d’urgence et un partage de trajet avec un proche sont disponibles. Ils ne remplacent pas les services de secours : en cas de danger, appelez vous-même les numéros d’urgence. Nous ne pouvons pas intervenir sur place. »', q));
add(h2('B.4', 'Conditions d’utilisation – responsabilité'));
add(p('[Clause de limitation de responsabilité à rédiger : la plateforme est un intermédiaire technique ; le conducteur répond de la conduite et du véhicule ; les exclusions ne s’appliquent pas là où la loi les interdit.]', q));
add(h2('B.5', 'Charte du conducteur – engagements'));
add(bullet('Je publie uniquement des trajets que je ferais de toute façon.'));
add(bullet('Ma participation demandée ne dépasse pas le plafond affiché ; je n’en tire pas de bénéfice.'));
add(bullet('Mon véhicule est en règle et assuré pour le transport de passagers [confirmation de l’assureur].'));
add(bullet('Je ne conduis pas sous l’emprise d’alcool, de drogue ou de fatigue ; je respecte le nombre de places.'));
add(bullet('J’accepte les contrôles de documents et la suspension en cas de pièce expirée ou de manquement grave.'));

