/**
 * Projets de textes juridiques, repris de apps/api/src/legal/legal.constants.ts (version « 1.1-projet »).
 * Ils ne sont PAS validés : ils attendent l'avis d'un avocat (docs/gestion/04-textes-contractuels.md) et doivent être
 * alignés sur le modèle « prix libre + commission + paiement Mobile Money » (FEATURES.md). À terme, ils devront être
 * servis par l'API pour n'avoir qu'une seule source.
 */
export type LegalSlug = 'conditions' | 'confidentialite' | 'charte';

export interface LegalText {
  slug: LegalSlug;
  title: string;
  version: string;
  /** Paragraphes ; un paragraphe commençant par « - » est une puce. */
  paragraphs: readonly string[];
}

export const LEGAL_STATUS = 'Version provisoire';
export const LEGAL_VERSION = '1.1-projet';

export const LEGAL_TEXTS: Record<LegalSlug, LegalText> = {
  conditions: {
    slug: 'conditions',
    title: "Conditions générales d'utilisation",
    version: LEGAL_VERSION,
    paragraphs: [
      "La plateforme permet à des particuliers de se mettre en relation pour partager un trajet que le conducteur effectue déjà pour son propre compte. Nous ne sommes pas transporteur, nous ne fournissons aucun service de transport et nous ne sommes pas partie au contrat de partage conclu entre conducteur et passager.",
      "Compte : réservé aux personnes majeures. Connexion par numéro de téléphone et code reçu par SMS. Vous êtes responsable de l'usage de votre numéro et de vos appareils. Un seul compte par personne.",
      "Conducteurs : le conducteur déclare détenir un permis valide, que son véhicule est en règle (carte grise, contrôle, assurance couvrant le transport de passagers à titre non professionnel [à confirmer]) et que chaque trajet publié était prévu indépendamment de la réservation. Nous pouvons refuser, suspendre ou retirer un conducteur, notamment si un document expire.",
      "Participation aux frais : la participation demandée au passager ne peut excéder le montant maximal affiché par la plateforme et ne doit pas procurer de bénéfice au conducteur. Pendant la phase pilote, le règlement se fait directement entre les personnes. Nous ne garantissons aucun montant.",
      "Réservation et annulation : le passager demande une place ; le conducteur l'accepte ou la refuse dans le délai affiché. Chacun peut annuler ; les annulations répétées ou tardives sont enregistrées et influencent l'indicateur de fiabilité.",
      "Remboursements : le montant à payer, commission comprise, est affiché avant chaque paiement. Vous êtes remboursé intégralement si le conducteur refuse ou n'accepte pas votre demande à temps, si le conducteur annule, ou si le trajet n'a pas lieu. Si vous annulez vous-même une réservation déjà acceptée, une retenue peut s'appliquer selon le délai restant avant le départ : le montant remboursé et la retenue éventuelle vous sont indiqués avant que vous confirmiez l'annulation. Le remboursement est fait sur le moyen de paiement utilisé [délai à confirmer avec le prestataire de paiement]. [Barème exact et traitement des litiges à valider par l'avocat.]",
      "Comportements interdits : utiliser la plateforme comme un service de taxi ou de transport professionnel ; publier de faux trajets ; harceler, discriminer ou menacer ; transporter des marchandises avec des passagers ; fournir de faux documents ; contourner les limites techniques. Nous surveillons les volumes inhabituels et pouvons demander des justificatifs, suspendre ou clore un compte, après examen par une personne.",
      "Sécurité : un bouton d'urgence et un partage de trajet avec un proche sont disponibles. Ils ne remplacent pas les services de secours : en cas de danger, appelez vous-même les numéros d'urgence. Nous ne pouvons pas intervenir sur place.",
      "Responsabilité : [clause de limitation de responsabilité à rédiger par l'avocat : la plateforme est un intermédiaire technique ; le conducteur répond de la conduite et du véhicule ; les exclusions ne s'appliquent pas là où la loi les interdit].",
      "Suppression : vous pouvez supprimer votre compte à tout moment depuis l'application. Une suspension décidée par nous est motivée et peut être contestée à [adresse].",
      'Droit applicable : droit béninois. [Médiation puis juridiction compétente à préciser.]',
    ],
  },
  confidentialite: {
    slug: 'confidentialite',
    title: 'Politique de confidentialité',
    version: LEGAL_VERSION,
    paragraphs: [
      "Responsable du traitement : [société, adresse]. Référent protection des données : [nom, adresse]. Récépissé de l'autorité de protection : [numéro].",
      "Données collectées : compte (téléphone, prénom, photo, ville, préférences) pour créer et sécuriser votre compte ; pour les conducteurs, pièces d'identité, permis, carte grise et véhicule pour vérifier que vous pouvez proposer des trajets ; trajets, réservations, messages et évaluations pour mettre en relation et assurer le service ; signalements, blocages, alertes d'urgence et journaux pour la sécurité.",
      "Localisation : uniquement lorsque vous utilisez la recherche de proximité, le suivi de trajet partagé ou l'alerte d'urgence. Votre domicile exact n'est jamais montré aux autres.",
      "Qui y accède : les autres membres voient votre prénom, votre photo, vos notes et, pour un trajet partagé, les informations nécessaires au rendez-vous. Notre équipe y accède selon son rôle, avec traçabilité. Nos prestataires techniques (hébergement, SMS, cartographie, notifications) traitent des données pour notre compte ; certains sont situés hors du Bénin [liste et garanties]. Nous ne vendons pas vos données.",
      "Durées : codes de connexion 24 h, position en direct 24 h, messages 12 mois, historique de trajets sous forme réduite [durée à confirmer], documents de conducteur jusqu'à la fermeture du compte.",
      "Vos droits : accès, rectification, suppression, opposition, depuis l'application (modification du profil, « Supprimer mon compte ») ou par [adresse] ; réponse sous 30 jours. Vous pouvez saisir l'autorité de protection des données.",
      "Sécurité : chiffrement des échanges, stockage privé des documents, accès restreint et journalisé. En cas d'incident grave, nous vous prévenons et informons l'autorité.",
    ],
  },
  charte: {
    slug: 'charte',
    title: 'Charte du conducteur',
    version: LEGAL_VERSION,
    paragraphs: [
      '- Je publie uniquement des trajets que je ferais de toute façon.',
      "- Ma participation demandée ne dépasse pas le plafond affiché ; je n'en tire pas de bénéfice.",
      "- Mon véhicule est en règle et assuré pour le transport de passagers [confirmation de l'assureur].",
      '- Je ne conduis pas sous l\'emprise d\'alcool, de drogue ou de fatigue ; je respecte le code de la route et le nombre de places.',
      "- J'arrive au point de rendez-vous convenu et je préviens en cas de retard ; je n'impose aucun détour non annoncé.",
      '- Je respecte les passagers et ne les discrimine pas.',
      "- J'accepte les contrôles de documents et la suspension en cas de pièce expirée ou de manquement grave.",
    ],
  },
};

export const LEGAL_SLUGS = Object.keys(LEGAL_TEXTS) as LegalSlug[];
