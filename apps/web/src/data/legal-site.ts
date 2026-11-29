import { LEGAL_STATUS } from './legal';

/**
 * Pages d'information du site (mentions légales, politique de cookies). Textes PROVISOIRES : les champs entre crochets
 * dépendent de la constitution de la société et de l'avis d'un avocat (docs/gestion). Ils ne sont pas acceptés par l'utilisateur
 * (information seulement), contrairement aux conditions et à la confidentialité versionnées dans l'API.
 */
export type SitePageSlug = 'mentions-legales' | 'cookies';

export interface SitePageText {
  slug: SitePageSlug;
  title: string;
  version: string;
  paragraphs: readonly string[];
}

export const SITE_PAGE_VERSION = '1.1-projet';

export const SITE_PAGES: Record<SitePageSlug, SitePageText> = {
  'mentions-legales': {
    slug: 'mentions-legales',
    title: 'Mentions légales',
    version: SITE_PAGE_VERSION,
    paragraphs: [
      'Éditeur du site et de l’application YENAWA : [raison sociale], [forme juridique], au capital de [montant] FCFA, [numéro RCCM], [numéro IFU], siège social : [adresse complète, Bénin].',
      'Directeur de la publication : [nom et fonction].',
      'Contact : [adresse e-mail] et [numéro de téléphone]. Les demandes relatives aux données personnelles : voir la politique de confidentialité.',
      'Hébergeur : [nom de l’hébergeur, adresse, pays].',
      'Nature du service : YENAWA met en relation des particuliers pour partager un trajet que le conducteur effectue déjà pour son propre compte. YENAWA n’est pas un transporteur et ne fournit aucun service de transport. Les règles d’usage figurent dans les conditions d’utilisation.',
      'Propriété intellectuelle : la marque YENAWA, le logo et les contenus du site appartiennent à l’éditeur [sous réserve de la vérification de disponibilité de la marque auprès de l’organisme compétent]. Toute reproduction sans autorisation est interdite.',
      'Licences de composants tiers : la police Inter (licence SIL Open Font License 1.1) et les icônes Lucide (licence ISC) sont utilisées conformément à leurs licences.',
      'Données personnelles : voir la politique de confidentialité. Cookies : voir la politique de cookies.',
      'Médiation et droit applicable : droit béninois. [Instance de médiation et juridiction compétente à préciser.]',
    ],
  },
  cookies: {
    slug: 'cookies',
    title: 'Politique de cookies',
    version: SITE_PAGE_VERSION,
    paragraphs: [
      'En bref : YENAWA n’utilise que des cookies indispensables au fonctionnement du service. Nous n’installons aucun cookie publicitaire, aucun outil de mesure d’audience et aucun traceur de réseau social.',
      'Cookies indispensables (déposés sans consentement, car sans eux vous ne pouvez pas rester connecté) :',
      '- cb_app_access : jeton de session qui vous identifie auprès du service. Illisible par les scripts du navigateur, supprimé après 14 minutes puis renouvelé tant que vous restez connecté.',
      '- cb_app_refresh : permet de renouveler la session sans vous redemander un code. Illisible par les scripts du navigateur, conservé 30 jours au plus, supprimé à la déconnexion.',
      '- cb_consent : mémorise votre choix sur les cookies facultatifs (accepter ou refuser) et sa date. Conservé 6 mois, puis la question est reposée.',
      'Stockage temporaire de l’onglet (effacé à la fermeture de l’onglet) : le numéro de téléphone saisi pendant la connexion, pour le code reçu par SMS ; la tentative de paiement en cours, pour éviter un double paiement si la page est rechargée.',
      'Mode hors ligne : l’application peut garder dans le navigateur des fichiers du site (pages publiques et fichiers statiques) pour fonctionner avec une connexion coupée. Aucune donnée personnelle (réservations, paiements, pièces d’identité) n’y est conservée.',
      'Cookies facultatifs : il n’y en a aucun aujourd’hui. Si nous en ajoutons un (par exemple une mesure d’audience), il ne sera déposé qu’après votre accord explicite, et le bandeau vous le redemandera.',
      'Votre choix : le bandeau propose « Tout accepter » et « Tout refuser », au même niveau. Refuser n’a aucune conséquence sur l’usage du service. Vous pouvez changer d’avis à tout moment avec « Gérer mes cookies » en bas de page. Vous pouvez aussi supprimer les cookies dans les réglages de votre navigateur : vous serez alors déconnecté.',
      'Contact pour toute question : [adresse e-mail]. Voir aussi la politique de confidentialité.',
    ],
  },
};

export { LEGAL_STATUS };
