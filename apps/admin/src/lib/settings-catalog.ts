/**
 * Réglages simples (un nombre ou un interrupteur) exposés par `GET /admin/settings`.
 * Bornes alignées sur SETTING_SCHEMAS (apps/api/src/admin/admin-settings.service.ts) ; l'API revalide de toute façon.
 */
export interface SimpleSetting {
  key: string;
  label: string;
  description: string;
  kind: 'number' | 'boolean';
  unit?: string;
  min?: number;
  max?: number;
  step?: string;
  group: 'trips' | 'booking' | 'reviews' | 'verification' | 'search';
}

export const SIMPLE_SETTINGS: SimpleSetting[] = [
  { key: 'trips.archiveAfterDays', label: 'Archivage des trajets', description: 'Un trajet terminé, annulé ou dont la date est passée est archivé automatiquement après ce délai.', kind: 'number', unit: 'jours', min: 1, max: 365, group: 'trips' },
  { key: 'trips.searchVisibleDaysBefore', label: 'Visibilité dans la recherche', description: 'Un trajet publié devient visible dans la recherche à partir de ce nombre de jours avant le départ.', kind: 'number', unit: 'jours', min: 1, max: 365, group: 'trips' },
  { key: 'search.maxSaved', label: 'Recherches enregistrées', description: 'Nombre maximal de recherches enregistrées (avec alerte) par utilisateur.', kind: 'number', min: 1, max: 100, group: 'search' },
  { key: 'booking.modifyUntilHours', label: 'Modification d’une réservation', description: 'Le passager peut modifier le nombre de places jusqu’à ce nombre d’heures avant le départ (0 : jusqu’au départ).', kind: 'number', unit: 'heures', min: 0, max: 72, group: 'booking' },
  { key: 'reviews.windowDays', label: 'Délai pour évaluer', description: 'Les évaluations sont possibles pendant ce nombre de jours après la fin du trajet.', kind: 'number', unit: 'jours', min: 1, max: 60, group: 'reviews' },
  { key: 'reviews.lowRatingThreshold', label: 'Seuil de note basse', description: 'Un conducteur dont la moyenne est inférieure à ce seuil est déprioritisé dans les résultats.', kind: 'number', min: 1, max: 5, step: '0.1', group: 'reviews' },
  { key: 'reviews.minCountForRanking', label: 'Évaluations minimales avant classement', description: 'Nombre d’évaluations à partir duquel la note influence le classement des trajets.', kind: 'number', min: 1, max: 500, group: 'reviews' },
  { key: 'identity.rejectedPurgeDays', label: 'Purge des pièces d’identité refusées', description: 'Les documents d’un dossier d’identité refusé sont supprimés après ce délai (conservation limitée, APDP).', kind: 'number', unit: 'jours', min: 1, max: 365, group: 'verification' },
  { key: 'vehicles.requireVerified', label: 'Véhicule vérifié obligatoire', description: 'Si activé, un conducteur ne peut publier un trajet qu’avec un véhicule vérifié par l’équipe.', kind: 'boolean', group: 'verification' },
];

export const SETTING_GROUPS: Record<SimpleSetting['group'], string> = {
  trips: 'Publication et archivage des trajets',
  search: 'Recherche',
  booking: 'Réservation',
  reviews: 'Évaluations',
  verification: 'Vérification des identités et des véhicules',
};

export const findSimpleSetting = (key: string): SimpleSetting | undefined => SIMPLE_SETTINGS.find((s) => s.key === key);

/** Ordre d'affichage des groupes. */
export const GROUP_ORDER: SimpleSetting['group'][] = ['trips', 'search', 'booking', 'reviews', 'verification'];
