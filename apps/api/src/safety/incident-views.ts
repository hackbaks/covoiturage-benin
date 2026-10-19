import { Prisma } from '@prisma/client';
import { categoryOf } from './incident-rules';

export const INCIDENT_INCLUDE = {
  author: { select: { id: true, firstName: true, lastName: true } },
  target: { select: { id: true, firstName: true, status: true } },
  messages: { orderBy: { createdAt: 'asc' }, select: { id: true, authorId: true, isStaff: true, internal: true, body: true, createdAt: true } },
} satisfies Prisma.ReportInclude;

export type IncidentRow = Prisma.ReportGetPayload<{ include: typeof INCIDENT_INCLUDE }>;

export interface PaymentSummary {
  id: string;
  status: string;
  passengerPaysXof: number;
  refundedXof: number;
  payoutStatus: string | null;
}

const base = (r: IncidentRow) => ({
  id: r.id,
  category: categoryOf(r.reason),
  status: r.status,
  createdAt: r.createdAt,
});

/**
 * Vue de l'auteur : son dossier, les échanges avec l'équipe (sans identité des agents) et le prénom de la personne visée.
 * Jamais de téléphone, de nom de famille ni d'identifiant de compte de l'autre partie.
 */
export function authorView(r: IncidentRow) {
  return {
    ...base(r),
    severity: r.severity,
    description: r.details,
    attachments: Array.isArray(r.attachments) ? (r.attachments as string[]) : [],
    tripId: r.tripId,
    bookingId: r.bookingId,
    paymentId: r.paymentId,
    paymentFrozen: r.paymentFrozen,
    resolution: r.resolution,
    handledAt: r.handledAt,
    target: r.target ? { firstName: r.target.firstName } : null,
    // Les notes internes de l'équipe ne sont jamais montrées à l'auteur.
    messages: r.messages.filter((m) => !m.internal).map((m) => ({ id: m.id, fromStaff: m.isStaff, body: m.body, createdAt: m.createdAt })),
  };
}

/** Vue de la personne visée : l'existence du dossier et son avancement seulement, rien de ce que l'auteur a écrit ou joint. */
export function targetView(r: IncidentRow) {
  return { ...base(r), role: 'TARGET' as const };
}

/** Vue de l'équipe : dossier complet, identité limitée au prénom et à l'initiale du nom. */
export function staffView(r: IncidentRow, payment: PaymentSummary | null, attachments: { key: string; url: string }[]) {
  return {
    ...base(r),
    severity: r.severity,
    description: r.details,
    attachments,
    tripId: r.tripId,
    bookingId: r.bookingId,
    paymentId: r.paymentId,
    paymentFrozen: r.paymentFrozen,
    paymentFreezeRequested: r.paymentFreezeRequested,
    payment,
    resolution: r.resolution,
    handledBy: r.handledBy,
    handledAt: r.handledAt,
    author: { id: r.author.id, firstName: r.author.firstName, lastNameInitial: r.author.lastName?.slice(0, 1) ?? null },
    // Noms attendus par le back-office : le signalant (prénom et initiale du nom) et la personne visée.
    reporterId: r.author.id,
    reporter: { id: r.author.id, firstName: r.author.firstName, lastName: r.author.lastName?.slice(0, 1) ?? null },
    targetId: r.targetId,
    target: r.target ? { id: r.target.id, firstName: r.target.firstName, status: r.target.status } : null,
    messages: r.messages.map((m) => ({ id: m.id, fromStaff: m.isStaff, internal: m.internal, authorId: m.authorId, body: m.body, createdAt: m.createdAt })),
  };
}

export function listItem(r: { id: string; reason: string; severity: string; status: string; paymentFrozen: boolean; paymentFreezeRequested?: boolean; createdAt: Date; author?: { firstName: string | null; lastName?: string | null } }, staff: boolean) {
  return {
    id: r.id,
    category: categoryOf(r.reason),
    severity: r.severity,
    status: r.status,
    paymentFrozen: r.paymentFrozen,
    ...(staff ? { paymentFreezeRequested: r.paymentFreezeRequested ?? false } : {}),
    createdAt: r.createdAt,
    ...(staff && r.author ? { authorFirstName: r.author.firstName, reporter: { firstName: r.author.firstName, lastName: r.author.lastName?.slice(0, 1) ?? null } } : {}),
  };
}
