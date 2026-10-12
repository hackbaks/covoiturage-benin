Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 12', title: 'Procédure d’astreinte et de traitement des alertes d’urgence', subtitle: 'Plateforme de partage de trajets — Bénin', conf: 'Document interne — à connaître de toute l’équipe d’astreinte', header: 'Procédure d’astreinte et de traitement des alertes d’urgence', toc: false });
add(h1('1.', 'Objet et limites'));
add(p('Lorsqu’un utilisateur appuie sur le bouton d’urgence, **l’équipe d’astreinte est alertée** et doit essayer de le joindre. **La société ne peut pas intervenir sur place** et ne promet aucun secours : l’application invite l’utilisateur à appeler lui-même les numéros d’urgence. Le rôle de l’équipe est de joindre la personne, vérifier sa situation, **aider à alerter les secours** et garder une trace.'));
add(h1('2.', 'Fonctionnement de l’alerte (état du produit)'));
add(bullet('Une alerte est enregistrée avec l’identité de l’utilisateur, le trajet concerné, une note éventuelle et **la position si le GPS était disponible**. Sans position, la page « Urgences » indique « Position indisponible : appelez la personne ».'));
add(bullet('Les personnes ayant un rôle de super-administrateur, de support ou de modération reçoivent une notification push ; **si le push est impossible** (aucun appareil enregistré, notifications désactivées ou jetons invalides), un SMS de secours est envoyé. Les deux ne partent donc pas en parallèle : chaque personne d’astreinte doit garder les notifications activées et un appareil enregistré.'));
add(bullet('Un second appui dans les deux minutes ne crée pas de doublon.'));
add(bullet('La page « Urgences » du back-office liste les alertes non traitées, avec téléphone et position, et permet de noter ce qui a été fait avant de clore.'));
add(h1('3.', 'Organisation de l’astreinte'));
add(table([2800, 6226], ['Élément', 'Règle'], [
  ['Horaires', 'De 07 h 00 à 22 h 00, 7 jours sur 7 pendant le pilote. En dehors, l’application devrait afficher que l’équipe n’est pas disponible [fonction à ajouter si retenu]'],
  ['Équipe', 'Au moins **deux personnes** désignées par période, une principale et une de renfort'],
  ['Rotation', 'Hebdomadaire ; planning communiqué chaque vendredi pour la semaine suivante'],
  ['Équipement', 'Téléphone chargé avec crédit d’appel, accès au back-office, notifications activées et testées chaque lundi'],
  ['Droits', 'Rôle support ou modération (jamais plus que nécessaire)'],
]));
add(caption('Tableau', 'Organisation de l’astreinte.'));
add(h1('4.', 'Délais cibles'));
add(table([5200, 3826], ['Étape', 'Délai cible'], [
  ['Prise en compte de l’alerte (ouverture dans le back-office)', '≤ 2 minutes'],
  ['Premier appel à la personne', '≤ 5 minutes'],
  ['Deuxième tentative en l’absence de réponse', '≤ 5 minutes après la première'],
  ['Contact du proche déclaré ou aide à l’appel des secours si injoignable ou en danger', '≤ 15 minutes'],
  ['Clôture documentée', 'Dès que la situation est stabilisée, le jour même'],
]));
add(caption('Tableau', 'Délais cibles. Ils sont des objectifs de service, non des garanties.'));
add(h1('5.', 'Déroulé de traitement'));
add(num('**Ouvrir** l’alerte dans « Urgences » ; relever le nom, le téléphone, le trajet, la note et la position (ou son absence).'));
add(num('**Appeler** la personne. Se présenter (« Ici l’équipe de [nom de l’application], vous avez déclenché une alerte »), demander si elle est en sécurité et où elle se trouve.'));
add(num('**Décider** selon l’arbre ci-dessous.'));
add(num('**Noter** dans le champ « Ce qui a été fait », puis marquer l’alerte comme traitée.'));
add(num('**Si nécessaire** : suspendre le compte concerné et ouvrir un signalement pour la modération.'));
add(h2('5.1', 'Arbre de décision'));
add(table([3000, 6026], ['Situation', 'Action'], [
  ['La personne répond et dit que tout va bien (déclenchement par erreur)', 'Noter « fausse alerte confirmée » ; clore'],
  ['La personne répond et signale un danger', 'La mettre en relation avec les secours : lui demander d’appeler le numéro d’urgence, ou le faire avec elle ; garder la ligne ouverte tant que possible'],
  ['La personne répond mais ne peut pas parler librement', 'Poser des questions fermées (oui ou non) ; en cas de doute, alerter les secours et le proche'],
  ['La personne ne répond pas après deux appels', 'Contacter l’autre participant du même trajet (coordonnées du back-office) ; contacter le proche déclaré ; si danger plausible, alerter les secours avec la position disponible'],
  ['La position est absente', 'S’appuyer sur le trajet (itinéraire et horaire) et sur la personne ; noter « position indisponible »'],
  ['Le trajet concerné est en cours avec un autre utilisateur', 'Ne rien divulguer de la personne qui a alerté sans nécessité ; informer l’autre participant seulement si cela protège quelqu’un'],
]));
add(caption('Tableau', 'Arbre de décision. Le jugement humain prime sur le tableau.'));
add(h1('6.', 'Ce qu’il ne faut pas faire'));
add(bullet('Ne jamais promettre qu’une aide arrivera.'));
add(bullet('Ne pas diffuser la position, le numéro ou l’identité de la personne en dehors de ce qui est nécessaire aux secours.'));
add(bullet('Ne pas clore une alerte sans l’avoir documentée.'));
add(bullet('Ne pas traiter par messagerie privée : tout passe par le back-office, qui journalise les actions.'));
add(h1('7.', 'Numéros d’urgence'));
add(p('Les numéros affichés par l’application sont **117** (police ou gendarmerie), **118** (sapeurs-pompiers) et **112** (urgence médicale). Ces valeurs sont des valeurs de départ **à faire vérifier auprès des autorités** avant le pilote ; elles se modifient dans le back-office (réglage « emergency.numbers »).'));
add(h1('8.', 'Suivi et amélioration'));
add(bullet('**Revue mensuelle** : nombre d’alertes, fausses alertes, délais réels de premier appel, cas sans position, difficultés.'));
add(bullet('**Revue immédiate** après toute alerte réelle (danger confirmé) : retour d’expérience sous 7 jours.'));
add(bullet('**Test à blanc** avant le pilote, puis chaque trimestre : déclencher une alerte d’essai et mesurer le délai de premier appel.'));
add(h1('9.', 'Planning d’astreinte et contacts'));
add(table([1800, 2500, 2500, 2226], ['Semaine du', 'Principal', 'Renfort', 'Téléphone'], [[' ', ' ', ' ', ' '], [' ', ' ', ' ', ' '], [' ', ' ', ' ', ' '], [' ', ' ', ' ', ' '], [' ', ' ', ' ', ' ']]));
add(caption('Tableau', 'Planning à compléter.'));
