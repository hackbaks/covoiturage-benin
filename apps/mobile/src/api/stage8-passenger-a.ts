/** Étape 8 — contrats API ajoutés pour les écrans « réservation » (annulation, demande en attente, trajet annulé, choix du pays). */
import type { AxiosInstance } from 'axios';
import { apiClient } from './instance';
import type { CancellationPolicy, ReservationItem } from './types';

const h = (): AxiosInstance => apiClient().http;
const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);

export type BookingModeSnapshot = 'AUTOMATIC' | 'MANUAL';

/** Vue passager du paiement (`passengerPaymentView` côté API) : montants réellement payés / remboursés. */
export interface ReservationPaymentView {
  id: string;
  status: string;
  totalXof: number;
  refundedXof: number;
  /** Montant effectivement payé, net des remboursements déjà décidés (0 si rien n'a été encaissé). */
  paidXof: number;
}

/**
 * `GET /reservations/:id` renvoie aussi les champs de la réservation (`...booking`) : mode figé, auteur de l'annulation,
 * identifiants des versions de règles acceptées, paiement. Les identifiants de version ne permettent PAS de relire les paliers.
 */
export type ReservationDetailV2 = ReservationItem & {
  bookingModeSnapshot?: BookingModeSnapshot | null;
  cancelledBy?: 'PASSENGER' | 'DRIVER' | 'SYSTEM' | null;
  cancellationVersionId?: string | null;
  commissionVersionId?: string | null;
  decidedAt?: string | null;
  payment?: ReservationPaymentView | null;
  paymentStatus?: string | null;
};

/** `GET /cancellation-policy` : barème EN VIGUEUR aujourd'hui (numéro de version inclus), pas celui d'une réservation. */
export type CancellationPolicyV2 = CancellationPolicy & { version?: number };

export interface CountryItem {
  id: string;
  isoCode: string;
  name: string;
  currencyCode: string;
  timezone: string;
}

/** Pays ouverts (route publique). */
export const listCountries = () => data<CountryItem[]>(h().get('/countries'));
