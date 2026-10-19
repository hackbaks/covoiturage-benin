/**
 * Chemins de l'API utilisés par le back-office, centralisés : un ajustement de contrat se fait ici.
 * Les entrées marquées « non vérifié » suivent FEATURES.md : l'API correspondante était en cours d'écriture
 * (incidents, remplacements, notifications, sécurité). Les autres ont été relues dans apps/api/src.
 */
export const EP = {
  // Finance (apps/api/src/payments)
  financeSummary: '/admin/finance/summary',
  financeAudit: '/transactions/audit',
  payment: (id: string) => `/payments/${id}`,
  paymentRefund: (id: string) => `/payments/${id}/refund`,
  disputeFreeze: (paymentId: string) => `/disputes/${paymentId}/freeze-payout`,
  disputeRelease: (paymentId: string) => `/disputes/${paymentId}/release`,
  commissionConfig: '/commissions/config',
  cancellationPolicy: '/cancellation-policy',
  setCommission: '/admin/settings/commission',
  setCancellation: '/admin/settings/cancellation',
  payoutSchedule: '/payouts/schedule',

  // Identité (apps/api/src/identity)
  identityPending: '/identity/pending',
  identityApprove: (id: string) => `/identity/approve/${id}`,
  identityReject: (id: string) => `/identity/reject/${id}`,
  identityDocument: (id: string) => `/identity/${id}/document-url`,
  identityStatus: (userId: string) => `/users/${userId}/identity-status`,

  // Pièces des conducteurs : lien signé court remis par l'API (rôle VERIFICATION), réponse { url, expiresInSeconds }
  driverDocumentUrl: (driverId: string, docId: string) => `/admin/drivers/${driverId}/documents/${docId}/url`,

  // Véhicules (apps/api/src/vehicles)
  vehiclesPending: '/admin/vehicles/pending',
  vehicle: (id: string) => `/admin/vehicles/${id}`,
  vehicleVerify: (id: string) => `/vehicles/${id}/verify`,

  // Évaluations (apps/api/src/reviews)
  reviewsPending: '/admin/reviews/pending',
  reviewModerate: (id: string) => `/admin/reviews/${id}/moderate`,
  ratingDelete: (id: string) => `/ratings/${id}`,

  // Incidents, remplacements, notifications, sécurité : contrats relus dans apps/api/src (safety, replacement, notifications, admin)
  incidents: '/incidents',
  incident: (id: string) => `/incidents/${id}`,
  incidentMessage: (id: string) => `/incidents/${id}/message`,
  incidentResolve: (id: string) => `/incidents/${id}/resolve`,
  replacements: '/admin/replacements',
  notificationStats: '/admin/notifications/stats',
  notificationSend: '/notifications/send',
  securitySummary: '/admin/security/summary',

  // Existants
  settings: '/admin/settings',
  setting: (key: string) => `/admin/settings/${encodeURIComponent(key)}`,
  auditLogs: '/admin/audit-logs',
  stats: '/admin/stats',
  me: '/admin/me',
  trips: '/admin/trips',
} as const;

/** Contrats supposés sans relecture du code de l'API : à confirmer dès que l'API est stabilisée. */
export const UNVERIFIED_CONTRACTS = [] as const;
