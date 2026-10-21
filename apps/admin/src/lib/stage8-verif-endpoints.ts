/** Routes d'API de l'étape 8 (vérification et suspension) : contrat M7 de docs/ETAPE8_CONTRATS_API.md et routes existantes. */
export const EP8 = {
  /** A11 (M7). Filtres : countryId, type ; pagination take/skip. */
  documentsPending: '/admin/documents/pending',
  /** A12 (M7). */
  vehiclesBlocked: '/admin/vehicles/blocked',
  /** A13 (M7). Filtre : outcome=failed. */
  tripsSuspensionCancelled: '/admin/trips/suspension-cancelled',
  /** A13 : reprise des remboursements en échec d'un trajet (MODERATION, FINANCE, SUPER_ADMIN) → { requeued, alreadyDone }. */
  tripRefundsRetry: (tripId: string) => `/admin/trips/${tripId}/refunds/retry`,
  /** A22 (M7). */
  dashboardVerification: '/admin/dashboard/verification',
  /** A10 : décision sur une pièce d'un véhicule (existant). */
  vehicleDocumentReview: (vehicleId: string, documentId: string) => `/admin/vehicles/${vehicleId}/documents/${documentId}/review`,
  /** A14 : suspension / réactivation d'un conducteur (existant ; le contrat M7 la nomme « suspend »). */
  driverSuspension: (driverId: string) => `/admin/drivers/${driverId}/suspension`,
  /** Pays ouverts (public) : noms pour le filtre et la colonne « Pays » de A11. */
  countries: '/countries',
} as const;
