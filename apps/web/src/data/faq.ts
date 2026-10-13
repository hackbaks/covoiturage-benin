export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ: readonly FaqItem[] = [
  { question: "Comment le prix d'un trajet est-il fixé ?", answer: "Le conducteur fixe librement le prix de sa place. La plateforme prélève une commission, affichée avant la réservation : vous connaissez donc le montant avant de confirmer." },
  { question: 'Comment se fait le paiement ?', answer: "Le paiement s'effectue dans l'application, par Mobile Money. Les opérateurs acceptés et le calendrier de reversement au conducteur seront précisés avant l'ouverture du service." },
  { question: 'Comment sont vérifiés les conducteurs et les véhicules ?', answer: "Une personne de l'équipe examine l'identité, le permis et les documents du véhicule avant la publication du premier trajet. Cette vérification réduit les risques ; elle ne les supprime pas." },
  { question: "À quoi servent les évaluations ?", answer: "Après chaque trajet, le conducteur et le passager s'évaluent mutuellement. Les notes aident chacun à choisir ses partenaires de route." },
  { question: 'Puis-je annuler une réservation ?', answer: "Oui, depuis l'application. Les conditions de remboursement dépendent du délai avant le départ ; elles sont affichées avant que vous confirmiez et feront partie des conditions générales, en cours de validation." },
  { question: 'Que faire en cas de problème pendant le trajet ?', answer: "En cas de danger, appelez immédiatement les secours. L'application propose une alerte et le partage du trajet avec un proche, mais notre équipe ne peut pas intervenir sur place." },
  { question: 'Le service couvre-t-il tout le Bénin ?', answer: "Non. Le pilote commence entre Porto-Novo et Cotonou. D'autres liaisons seront ouvertes progressivement." },
  { question: 'Comment supprimer mon compte et mes données ?', answer: "Depuis l'application (« Supprimer mon compte ») ou en nous écrivant via la page Contact. Nous répondons dans un délai de 30 jours." },
];
